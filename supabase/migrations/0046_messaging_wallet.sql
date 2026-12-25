-- Messaging credits: per-school wallet + auditable ledger, platform pricing,
-- per-category notification preferences, free in-app notifications, delivery log.
-- Wallet writes happen ONLY through the SECURITY DEFINER functions below, which
-- are callable by the service role (server) alone.

-- ---------- platform settings (single row, server-only) ----------
create table if not exists public.messaging_settings (
  id int primary key default 1 check (id = 1),
  naira_per_credit numeric not null default 10,
  sms_credits int not null default 1,
  whatsapp_credits int not null default 2,
  starter_credits int not null default 50,
  min_recharge_credits int not null default 100,
  daily_cap_per_school int not null default 200,
  low_balance_threshold int not null default 20,
  updated_at timestamptz not null default now()
);
insert into public.messaging_settings (id) values (1) on conflict do nothing;
alter table public.messaging_settings enable row level security;

create table if not exists public.credit_packages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  credits int not null check (credits > 0),
  price_kobo bigint not null check (price_kobo > 0),
  active boolean not null default true,
  sort int not null default 0
);
alter table public.credit_packages enable row level security;
insert into public.credit_packages (name, credits, price_kobo, sort)
select * from (values
  ('Starter', 100, 100000, 1),
  ('Standard', 500, 500000, 2),
  ('Plus', 1500, 1500000, 3)
) v(name, credits, price_kobo, sort)
where not exists (select 1 from public.credit_packages);

-- ---------- wallet + ledger ----------
create table if not exists public.school_wallets (
  school_id uuid primary key references public.schools(id) on delete cascade,
  balance int not null default 0 check (balance >= 0),
  reserved int not null default 0 check (reserved >= 0),
  purchased_total int not null default 0,
  promo_total int not null default 0,
  consumed_total int not null default 0,
  status text not null default 'active' check (status in ('active','suspended')),
  daily_cap_override int,
  created_at timestamptz not null default now()
);
alter table public.school_wallets enable row level security;
create policy wallets_owner_read on public.school_wallets for select
  using (exists (select 1 from public.user_roles ur where ur.user_id = auth.uid()
    and ur.school_id = school_wallets.school_id and ur.role in ('owner','principal','finance')));

create table if not exists public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  type text not null check (type in ('purchase','starter','promo','reserve','debit','release','refund','adjustment')),
  balance_delta int not null default 0,
  reserved_delta int not null default 0,
  balance_after int not null,
  idempotency_key text not null unique,
  reference text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists wallet_tx_school_idx on public.wallet_transactions (school_id, created_at desc);
alter table public.wallet_transactions enable row level security;
create policy wallet_tx_owner_read on public.wallet_transactions for select
  using (exists (select 1 from public.user_roles ur where ur.user_id = auth.uid()
    and ur.school_id = wallet_transactions.school_id and ur.role in ('owner','principal','finance')));

-- Atomic wallet operation. Idempotent on p_key. Never lets a balance go negative.
create or replace function public.wallet_apply(
  p_school uuid, p_op text, p_credits int, p_key text, p_ref text default null, p_meta jsonb default '{}'::jsonb
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  w public.school_wallets;
  existing public.wallet_transactions;
  bd int := 0; rd int := 0; new_bal int;
begin
  if p_credits is null or p_credits <= 0 then
    return jsonb_build_object('ok', false, 'error', 'Credits must be positive.');
  end if;
  select * into existing from public.wallet_transactions where idempotency_key = p_key;
  if found then
    return jsonb_build_object('ok', true, 'duplicate', true, 'balance', existing.balance_after);
  end if;

  insert into public.school_wallets (school_id) values (p_school) on conflict do nothing;
  select * into w from public.school_wallets where school_id = p_school for update;

  if p_op in ('purchase','starter','promo','refund','adjustment') then
    bd := p_credits;
  elsif p_op = 'reserve' then
    if w.status <> 'active' then return jsonb_build_object('ok', false, 'error', 'Messaging is suspended for this school.'); end if;
    if w.balance < p_credits then return jsonb_build_object('ok', false, 'error', 'Not enough credits.', 'balance', w.balance); end if;
    bd := -p_credits; rd := p_credits;
  elsif p_op = 'debit' then
    if w.reserved < p_credits then return jsonb_build_object('ok', false, 'error', 'Nothing reserved to settle.'); end if;
    rd := -p_credits;
  elsif p_op = 'release' then
    if w.reserved < p_credits then return jsonb_build_object('ok', false, 'error', 'Nothing reserved to release.'); end if;
    bd := p_credits; rd := -p_credits;
  else
    return jsonb_build_object('ok', false, 'error', 'Unknown operation.');
  end if;

  update public.school_wallets set
    balance = balance + bd,
    reserved = reserved + rd,
    purchased_total = purchased_total + case when p_op = 'purchase' then p_credits else 0 end,
    promo_total = promo_total + case when p_op in ('promo','starter') then p_credits else 0 end,
    consumed_total = consumed_total + case when p_op = 'debit' then p_credits else 0 end
  where school_id = p_school returning balance into new_bal;

  insert into public.wallet_transactions (school_id, type, balance_delta, reserved_delta, balance_after, idempotency_key, reference, meta)
  values (p_school, p_op, bd, rd, new_bal, p_key, p_ref, p_meta);

  return jsonb_build_object('ok', true, 'balance', new_bal);
end $$;
revoke all on function public.wallet_apply(uuid, text, int, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.wallet_apply(uuid, text, int, text, text, jsonb) to service_role;

-- Free starter credits: once per school (idempotent key), including existing schools.
do $$
declare s record; n int;
begin
  select starter_credits into n from public.messaging_settings where id = 1;
  for s in select id from public.schools loop
    perform public.wallet_apply(s.id, 'starter', n, 'starter:' || s.id::text, 'starter', '{}'::jsonb);
  end loop;
end $$;

-- ---------- per-category preferences (paid channels opt-in) ----------
create table if not exists public.notification_prefs (
  school_id uuid not null references public.schools(id) on delete cascade,
  category text not null check (category in ('fee_reminder','payment_receipt','absence','results','announcement')),
  in_app boolean not null default true,
  sms boolean not null default false,
  whatsapp boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (school_id, category)
);
alter table public.notification_prefs enable row level security;
create policy notification_prefs_staff_read on public.notification_prefs for select
  using (exists (select 1 from public.user_roles ur where ur.user_id = auth.uid()
    and ur.school_id = notification_prefs.school_id and ur.role in ('owner','principal','teacher','finance')));

-- ---------- free in-app notifications ----------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  user_id uuid not null,
  category text not null,
  title text not null,
  body text,
  link text,
  pupil_id uuid,
  dedupe_key text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
create policy notifications_own_read on public.notifications for select using (user_id = auth.uid());
create policy notifications_own_mark_read on public.notifications for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------- delivery log for paid messages ----------
create table if not exists public.message_delivery_logs (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  channel text not null check (channel in ('sms','whatsapp')),
  category text not null,
  pupil_id uuid,
  attendance_key text,
  to_phone text,
  status text not null default 'queued' check (status in ('queued','sent','delivered','failed')),
  credits int not null default 0,
  provider_ref text,
  error text,
  sent_by uuid,
  created_at timestamptz not null default now()
);
create unique index if not exists message_logs_attendance_once
  on public.message_delivery_logs (attendance_key, channel) where attendance_key is not null and status <> 'failed';
create index if not exists message_logs_school_idx on public.message_delivery_logs (school_id, created_at desc);
alter table public.message_delivery_logs enable row level security;
create policy message_logs_owner_read on public.message_delivery_logs for select
  using (exists (select 1 from public.user_roles ur where ur.user_id = auth.uid()
    and ur.school_id = message_delivery_logs.school_id and ur.role in ('owner','principal')));

-- ---------- consent + suspension ----------
alter table public.profiles add column if not exists sms_consent boolean not null default false;
alter table public.profiles add column if not exists whatsapp_consent boolean not null default false;
alter table public.profiles add column if not exists consent_at timestamptz;
