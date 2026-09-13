-- 0021_payment_reversals.sql
-- Safe finance-only reversal ledger. Reversals NEVER delete a payment — they
-- record who reversed it, why, when, how much invoice application was rolled
-- back, and how much credit was reclaimed. If the original payment's fee
-- credit was already consumed, the reversal is FLAGGED for finance review
-- instead of being applied destructively (prevents negative balances).
--
-- RLS: school staff (finance/owner/principal) + super_admin read only.
-- All writes are server-side (service role).

create table if not exists public.payment_reversals (
  id                    uuid primary key default gen_random_uuid(),
  payment_id            uuid not null references public.payments(id) on delete cascade,
  school_id             uuid not null references public.schools(id) on delete cascade,
  pupil_id              uuid,
  reason                text not null,
  reversed_by           uuid references auth.users(id) on delete set null,
  reversed_at           timestamptz not null default now(),
  applied_reversed_kobo bigint not null default 0,
  credit_reversed_kobo  bigint not null default 0,
  flagged               boolean not null default false,
  review_note           text
);

-- One reversal per payment.
create unique index if not exists payrev_payment_uniq on public.payment_reversals (payment_id);
create index if not exists payrev_school_idx on public.payment_reversals (school_id);

alter table public.payment_reversals enable row level security;

drop policy if exists payrev_read on public.payment_reversals;
create policy payrev_read
  on public.payment_reversals for select
  using (
    exists (
      select 1 from public.user_roles ur
      where ur.user_id = auth.uid() and ur.role = 'super_admin'
    )
    or exists (
      select 1 from public.user_roles ur
      where ur.user_id = auth.uid()
        and ur.school_id = payment_reversals.school_id
        and ur.role in ('finance','owner','principal')
    )
  );

revoke insert, update, delete on public.payment_reversals from anon, authenticated;
