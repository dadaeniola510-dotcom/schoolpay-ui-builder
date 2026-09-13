-- 0020_payment_methods_credits.sql
-- Flexible payment methods + finance approval + fee credit system.
--
-- Additive only — does NOT alter existing payments/invoices/fee_structures
-- tables or their RLS. New tables:
--   payment_declarations    parent-submitted manual payments pending finance approval
--   fee_credits             reusable credit ledger (overpayment / reversal credit)
--   fee_credit_allocations  auditable credit usage against invoices
-- Plus two school-level columns: accept_paystack, payment_instructions.
--
-- RLS: school-scoped; parents read only their own children's rows; school
-- staff (finance/owner/principal) read their school's rows; super_admin all.
-- All writes happen server-side (service role) — clients have SELECT only.

-- ---------------------------------------------------------------------------
-- School-level payment settings
-- ---------------------------------------------------------------------------
alter table public.schools add column if not exists accept_paystack boolean not null default true;
alter table public.schools add column if not exists payment_instructions text;

-- ---------------------------------------------------------------------------
-- payment_declarations
-- ---------------------------------------------------------------------------
create table if not exists public.payment_declarations (
  id              uuid primary key default gen_random_uuid(),
  school_id       uuid not null references public.schools(id) on delete cascade,
  pupil_id        uuid not null references public.pupils(id) on delete cascade,
  declared_by     uuid not null references auth.users(id) on delete cascade,
  amount_kobo     bigint not null check (amount_kobo > 0),
  payment_date    date not null,
  method          text not null,
  reference       text,
  note            text,
  proof_url       text,
  status          text not null default 'pending'
                  check (status in ('pending','approved','rejected','needs_clarification')),
  review_note     text,
  reviewed_by     uuid references auth.users(id) on delete set null,
  reviewed_at     timestamptz,
  approved_payment_id uuid,  -- references payments(id) once approved (no FK: payments may predate)
  created_at      timestamptz not null default now()
);

create index if not exists paydecl_school_idx     on public.payment_declarations (school_id);
create index if not exists paydecl_pupil_idx      on public.payment_declarations (pupil_id);
create index if not exists paydecl_declared_by_idx on public.payment_declarations (declared_by);
create index if not exists paydecl_status_idx     on public.payment_declarations (status);
create index if not exists paydecl_created_idx    on public.payment_declarations (created_at desc);
-- Idempotency: a (school, reference) pair is unique when a reference is given,
-- so a parent cannot submit the same bank-transfer reference twice.
create unique index if not exists paydecl_school_ref_uniq
  on public.payment_declarations (school_id, reference)
  where reference is not null and btrim(reference) <> '';

-- ---------------------------------------------------------------------------
-- fee_credits  (immutable credit ledger; remaining decremented on use)
-- ---------------------------------------------------------------------------
create table if not exists public.fee_credits (
  id                     uuid primary key default gen_random_uuid(),
  school_id              uuid not null references public.schools(id) on delete cascade,
  pupil_id               uuid not null references public.pupils(id) on delete cascade,
  source_payment_id      uuid,                       -- payment that created the credit
  source_declaration_id  uuid references public.payment_declarations(id) on delete set null,
  original_amount_kobo    bigint not null check (original_amount_kobo > 0),
  used_amount_kobo        bigint not null default 0 check (used_amount_kobo >= 0),
  remaining_amount_kobo   bigint not null check (remaining_amount_kobo >= 0),
  created_at             timestamptz not null default now(),
  check (used_amount_kobo + remaining_amount_kobo = original_amount_kobo)
);

create index if not exists cred_school_idx on public.fee_credits (school_id);
create index if not exists cred_pupil_idx  on public.fee_credits (pupil_id);
create index if not exists cred_avail_idx  on public.fee_credits (pupil_id, remaining_amount_kobo);

-- ---------------------------------------------------------------------------
-- fee_credit_allocations  (auditable credit usage against invoices)
-- ---------------------------------------------------------------------------
create table if not exists public.fee_credit_allocations (
  id             uuid primary key default gen_random_uuid(),
  fee_credit_id  uuid not null references public.fee_credits(id) on delete cascade,
  school_id      uuid not null references public.schools(id) on delete cascade,
  pupil_id       uuid not null references public.pupils(id) on delete cascade,
  invoice_id     uuid,
  amount_kobo    bigint not null check (amount_kobo > 0),
  allocated_at   timestamptz not null default now()
);

create index if not exists credalloc_credit_idx  on public.fee_credit_allocations (fee_credit_id);
create index if not exists credalloc_pupil_idx   on public.fee_credit_allocations (pupil_id);
create index if not exists credalloc_invoice_idx  on public.fee_credit_allocations (invoice_id);

-- ===========================================================================
-- RLS
-- ===========================================================================
alter table public.payment_declarations enable row level security;
alter table public.fee_credits          enable row level security;
alter table public.fee_credit_allocations enable row level security;

-- Reusable membership predicates.
-- staff_of(school_id): finance/owner/principal of the school (or super_admin).
-- parent_of(pupil_id): the pupil's linked parent.

-- payment_declarations: SELECT — parent of the pupil OR school staff OR super_admin.
drop policy if exists paydecl_read on public.payment_declarations;
create policy paydecl_read
  on public.payment_declarations for select
  using (
    exists (
      select 1 from public.user_roles ur
      where ur.user_id = auth.uid() and ur.role = 'super_admin'
    )
    or exists (
      select 1 from public.user_roles ur
      where ur.user_id = auth.uid()
        and ur.school_id = payment_declarations.school_id
        and ur.role in ('finance','owner','principal')
    )
    or exists (
      select 1 from public.pupils p
      where p.id = payment_declarations.pupil_id
        and p.parent_id = auth.uid()
    )
  );
-- No INSERT/UPDATE/DELETE policies → clients cannot mutate; service role only.

-- fee_credits: SELECT — parent of the pupil OR school staff OR super_admin.
drop policy if exists cred_read on public.fee_credits;
create policy cred_read
  on public.fee_credits for select
  using (
    exists (
      select 1 from public.user_roles ur
      where ur.user_id = auth.uid() and ur.role = 'super_admin'
    )
    or exists (
      select 1 from public.user_roles ur
      where ur.user_id = auth.uid()
        and ur.school_id = fee_credits.school_id
        and ur.role in ('finance','owner','principal')
    )
    or exists (
      select 1 from public.pupils p
      where p.id = fee_credits.pupil_id and p.parent_id = auth.uid()
    )
  );

-- fee_credit_allocations: SELECT — same model.
drop policy if exists credalloc_read on public.fee_credit_allocations;
create policy credalloc_read
  on public.fee_credit_allocations for select
  using (
    exists (
      select 1 from public.user_roles ur
      where ur.user_id = auth.uid() and ur.role = 'super_admin'
    )
    or exists (
      select 1 from public.user_roles ur
      where ur.user_id = auth.uid()
        and ur.school_id = fee_credit_allocations.school_id
        and ur.role in ('finance','owner','principal')
    )
    or exists (
      select 1 from public.pupils p
      where p.id = fee_credit_allocations.pupil_id and p.parent_id = auth.uid()
    )
  );

-- Revoke client write access explicitly (defence in depth).
revoke insert, update, delete on public.payment_declarations  from anon, authenticated;
revoke insert, update, delete on public.fee_credits            from anon, authenticated;
revoke insert, update, delete on public.fee_credit_allocations from anon, authenticated;
