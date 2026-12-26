-- Migration: teacher_subjects join table
-- Run this in the Supabase Dashboard SQL Editor.
--
-- This replaces the app_metadata workaround for teacher-subject assignments
-- with a proper database table that can be joined in reports.
--
-- After running this migration, the application code automatically detects
-- the table and uses it instead of auth user app_metadata.
-- =============================================================================

CREATE TABLE IF NOT EXISTS teacher_subjects (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id  uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subject_id  uuid        NOT NULL REFERENCES subjects(id)  ON DELETE CASCADE,
  school_id   uuid        NOT NULL REFERENCES schools(id)   ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE(teacher_id, subject_id)
);

-- Enable Row Level Security
ALTER TABLE teacher_subjects ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist (safe to re-run)
DROP POLICY IF EXISTS "ts_teachers_read_own"      ON teacher_subjects;
DROP POLICY IF EXISTS "ts_staff_read_school"      ON teacher_subjects;
DROP POLICY IF EXISTS "ts_principals_manage"       ON teacher_subjects;

-- Teachers can read their own assignments
CREATE POLICY "ts_teachers_read_own" ON teacher_subjects
  FOR SELECT
  USING ( teacher_id = auth.uid() );

-- Principals and Owners can read all assignments for their school
CREATE POLICY "ts_staff_read_school" ON teacher_subjects
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM user_roles ur
      WHERE ur.user_id   = auth.uid()
        AND ur.school_id = teacher_subjects.school_id
        AND ur.role IN ('principal', 'owner', 'finance', 'finance_staff')
    )
  );

-- Only principals and owners can insert/update/delete for their school
CREATE POLICY "ts_principals_manage" ON teacher_subjects
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM user_roles ur
      WHERE ur.user_id   = auth.uid()
        AND ur.school_id = teacher_subjects.school_id
        AND ur.role IN ('principal', 'owner')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM user_roles ur
      WHERE ur.user_id   = auth.uid()
        AND ur.school_id = teacher_subjects.school_id
        AND ur.role IN ('principal', 'owner')
    )
  );

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_ts_teacher ON teacher_subjects(teacher_id);
CREATE INDEX IF NOT EXISTS idx_ts_subject ON teacher_subjects(subject_id);
CREATE INDEX IF NOT EXISTS idx_ts_school  ON teacher_subjects(school_id);

-- =============================================================================
-- OPTIONAL: Backfill from existing app_metadata assignments
-- Run this section ONLY if you previously used the app_metadata workaround
-- and want to migrate existing assignments into the new table.
-- It is safe to run — it uses INSERT ... ON CONFLICT DO NOTHING.
-- =============================================================================

-- DO $$
-- DECLARE
--   u RECORD;
--   s RECORD;
-- BEGIN
--   FOR u IN SELECT id FROM auth.users LOOP
--     IF u.id IS NULL THEN CONTINUE; END IF;
--     IF jsonb_typeof((SELECT app_metadata->'assigned_subjects' FROM auth.users WHERE id = u.id)) = 'array' THEN
--       FOR s IN
--         SELECT value::text AS sid FROM jsonb_array_elements(
--           (SELECT app_metadata->'assigned_subjects' FROM auth.users WHERE id = u.id)
--         )
--       LOOP
--         INSERT INTO teacher_subjects (teacher_id, subject_id, school_id)
--         SELECT u.id, s.sid::uuid, sub.school_id
--         FROM subjects sub WHERE sub.id = s.sid::uuid
--         ON CONFLICT (teacher_id, subject_id) DO NOTHING;
--       END LOOP;
--     END IF;
--   END LOOP;
-- END $$;

-- =============================================================================
-- OPTIONAL: Add a column to schools for "Allow Principal to manage fees"
-- Default: false (principal does NOT have financial access unless owner enables)
-- =============================================================================

ALTER TABLE schools ADD COLUMN IF NOT EXISTS principal_fee_access boolean NOT NULL DEFAULT false;
-- =============================================================================
-- Migration 0002: Subscription lifecycle, communication config, permissions,
--                 Paystack subaccount fields, payment types.
-- Safe to re-run (uses IF NOT EXISTS / ADD VALUE IF NOT EXISTS).
-- Does NOT drop or alter existing data.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Platform admin role (the app_role enum currently lacks "admin")
-- ---------------------------------------------------------------------------
ALTER TYPE app_role ADD VALUE IF NOT EXISTS 'admin';

-- ---------------------------------------------------------------------------
-- 2. Subscription lifecycle fields
-- ---------------------------------------------------------------------------
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS trial_start   timestamptz;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS trial_end     timestamptz;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS grace_until   timestamptz;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS current_period_end date;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS suspended_at  timestamptz;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS updated_at   timestamptz NOT NULL DEFAULT now();

-- Backfill trial window for existing trial rows that have no trial_start
UPDATE subscriptions
   SET trial_start = COALESCE(trial_start, now()),
       trial_end   = COALESCE(trial_end, now() + interval '14 days')
 WHERE trial_start IS NULL AND status = 'trial';

-- ---------------------------------------------------------------------------
-- 3. Owner permission: allow principal to manage fees (default OFF)
-- ---------------------------------------------------------------------------
ALTER TABLE schools ADD COLUMN IF NOT EXISTS principal_fee_access boolean NOT NULL DEFAULT false;

-- ---------------------------------------------------------------------------
-- 4. Payments: distinguish subscription vs fee payments + idempotency
-- ---------------------------------------------------------------------------
ALTER TABLE payments ADD COLUMN IF NOT EXISTS payment_type text NOT NULL DEFAULT 'fees';
ALTER TABLE payments ADD COLUMN IF NOT EXISTS subscription_id uuid;
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_reference_unique ON payments(reference);

-- ---------------------------------------------------------------------------
-- 5. Communication configuration (one row per channel per school)
--    Secrets (API keys / passwords) are stored here and protected by RLS so
--    only school principals/owners/finance staff can read them.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sms_config (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id    uuid        NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  provider     text,
  api_key      text,
  sender_id    text,
  base_url     text,
  connected    boolean     NOT NULL DEFAULT false,
  last_tested_at timestamptz,
  last_test_ok boolean,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (school_id)
);
ALTER TABLE sms_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY IF NOT EXISTS "sms_staff_read_write" ON sms_config
  FOR ALL USING (
    EXISTS (SELECT 1 FROM user_roles ur
            WHERE ur.user_id = auth.uid()
              AND ur.school_id = sms_config.school_id
              AND ur.role IN ('principal','owner','finance'))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM user_roles ur
            WHERE ur.user_id = auth.uid()
              AND ur.school_id = sms_config.school_id
              AND ur.role IN ('principal','owner','finance'))
  );

CREATE TABLE IF NOT EXISTS email_config (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id    uuid        NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  provider     text,
  smtp_host    text,
  smtp_port    int,
  smtp_user    text,
  smtp_password text,
  from_address text,
  from_name    text,
  secure       boolean,
  connected    boolean     NOT NULL DEFAULT false,
  last_tested_at timestamptz,
  last_test_ok boolean,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (school_id)
);
ALTER TABLE email_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY IF NOT EXISTS "email_staff_read_write" ON email_config
  FOR ALL USING (
    EXISTS (SELECT 1 FROM user_roles ur
            WHERE ur.user_id = auth.uid()
              AND ur.school_id = email_config.school_id
              AND ur.role IN ('principal','owner','finance'))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM user_roles ur
            WHERE ur.user_id = auth.uid()
              AND ur.school_id = email_config.school_id
              AND ur.role IN ('principal','owner','finance'))
  );

CREATE TABLE IF NOT EXISTS whatsapp_config (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id    uuid        NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  provider     text,
  api_key      text,
  phone_id     text,
  business_id  text,
  webhook_token text,
  connected    boolean     NOT NULL DEFAULT false,
  last_tested_at timestamptz,
  last_test_ok boolean,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (school_id)
);
ALTER TABLE whatsapp_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY IF NOT EXISTS "wa_staff_read_write" ON whatsapp_config
  FOR ALL USING (
    EXISTS (SELECT 1 FROM user_roles ur
            WHERE ur.user_id = auth.uid()
              AND ur.school_id = whatsapp_config.school_id
              AND ur.role IN ('principal','owner','finance'))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM user_roles ur
            WHERE ur.user_id = auth.uid()
              AND ur.school_id = whatsapp_config.school_id
              AND ur.role IN ('principal','owner','finance'))
  );

-- ---------------------------------------------------------------------------
-- 6. Paystack subaccount fields on schools (some may already exist)
-- ---------------------------------------------------------------------------
ALTER TABLE schools ADD COLUMN IF NOT EXISTS paystack_subaccount_code text;
ALTER TABLE schools ADD COLUMN IF NOT EXISTS settlement_bank          text;
ALTER TABLE schools ADD COLUMN IF NOT EXISTS account_number          text;
ALTER TABLE schools ADD COLUMN IF NOT EXISTS account_name             text;
ALTER TABLE schools ADD COLUMN IF NOT EXISTS paystack_connected       boolean NOT NULL DEFAULT false;

-- ---------------------------------------------------------------------------
-- 7. Subscription event history (audit of state transitions + payments)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS subscription_events (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id    uuid        NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  event        text        NOT NULL,            -- trial_started, trial_expiring, payment_required, grace_started, suspended, reactivated, payment_received
  reference    text,                            -- Paystack reference when relevant
  amount_kobo  bigint,
  detail       jsonb,
  created_at   timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE subscription_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY IF NOT EXISTS "subev_staff_read" ON subscription_events
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM user_roles ur
            WHERE ur.user_id = auth.uid()
              AND ur.school_id = subscription_events.school_id
              AND ur.role IN ('principal','owner','finance'))
  );
CREATE INDEX IF NOT EXISTS idx_subev_school ON subscription_events(school_id);

-- ---------------------------------------------------------------------------
-- 8b. Reminder log (tracks each reminder send — success/failure/duplicate)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reminder_log (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id    uuid        NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  pupil_id     uuid        REFERENCES pupils(id) ON DELETE CASCADE,
  channel      text        NOT NULL,
  success      boolean     NOT NULL DEFAULT false,
  error        text,
  sent_at      timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE reminder_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY IF NOT EXISTS "remlog_staff_read" ON reminder_log
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM user_roles ur
            WHERE ur.user_id = auth.uid()
              AND ur.school_id = reminder_log.school_id
              AND ur.role IN ('principal','owner','finance'))
  );
CREATE INDEX IF NOT EXISTS idx_remlog_school_pupil ON reminder_log(school_id, pupil_id);

-- ---------------------------------------------------------------------------
-- 9. Fee overrides (ensure table exists with the expected columns)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS fee_overrides (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id    uuid        NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  pupil_id     uuid        REFERENCES pupils(id) ON DELETE CASCADE,
  class_id     uuid        REFERENCES classes(id) ON DELETE CASCADE,
  fee_structure_id uuid    REFERENCES fee_structures(id) ON DELETE CASCADE,
  label        text,
  amount_kobo  bigint      NOT NULL,
  kind         text        NOT NULL DEFAULT 'discount',  -- discount | surcharge | waiver
  reason       text,
  created_by   uuid,
  created_at   timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE fee_overrides ENABLE ROW LEVEL SECURITY;
CREATE POLICY IF NOT EXISTS "fee_overrides_school_staff" ON fee_overrides
  FOR ALL USING (
    EXISTS (SELECT 1 FROM user_roles ur
            WHERE ur.user_id = auth.uid()
              AND ur.school_id = fee_overrides.school_id
              AND ur.role IN ('principal','owner','finance'))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM user_roles ur
            WHERE ur.user_id = auth.uid()
              AND ur.school_id = fee_overrides.school_id
              AND ur.role IN ('principal','owner','finance'))
  );


-- =============================================================================
-- Migration 0003: per-school homepage settings (see supabase/migrations/0003_school_homepage_settings.sql)
-- =============================================================================
-- =============================================================================
-- 0003_school_homepage_settings.sql
-- Per-school homepage content & branding (drives /s/[school-slug] pages).
--
-- Schema choice: a dedicated settings table (like sms_config / email_config /
-- whatsapp_config) instead of new columns on `schools`, so the homepage feature
-- is self-contained and schools stays the identity record.
--
-- Reads are public (the homepage is public marketing content); all writes go
-- through service-role server functions guarded by requireSchoolAdmin().
-- =============================================================================

CREATE TABLE IF NOT EXISTS school_homepage_settings (
  school_id     uuid        PRIMARY KEY REFERENCES schools(id) ON DELETE CASCADE,
  display_name  text,
  tagline       text,
  primary_color text,
  address       text,
  phone         text,
  logo_url      text,
  hero_image_url text,
  campus_photos jsonb       NOT NULL DEFAULT '[]'::jsonb,
  stat_years    text,
  stat_students text,
  stat_ratio    text,
  updated_at    timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE school_homepage_settings ENABLE ROW LEVEL SECURITY;

-- Public read: the school homepage is served to anonymous visitors.
DROP POLICY IF EXISTS "Public read school homepage settings" ON school_homepage_settings;
CREATE POLICY "Public read school homepage settings"
  ON school_homepage_settings FOR SELECT
  USING (true);

-- Public bucket for school-uploaded homepage media (hero, campus photos, logo).
-- Uploads go through service-role server functions; the bucket only needs
-- public read so <img> tags on the public homepage can load the files.
INSERT INTO storage.buckets (id, name, public)
VALUES ('school-homepage-media', 'school-homepage-media', true)
ON CONFLICT (id) DO NOTHING;

-- The old single global template table is superseded by per-school settings
-- (the homepage structure is fixed; only content/branding varies per school).
DROP TABLE IF EXISTS homepage_template;

-- ---------------------------------------------------------------------------
-- 0005: Admissions applications (public Apply Now -> principal review)
-- ---------------------------------------------------------------------------
-- ---------------------------------------------------------------------------
-- 0005: Admissions applications (public "Apply Now" → principal review)
--
-- Parents submit an application from the public school homepage (/s/[slug]).
-- Principals/owners review submissions on /principal/admissions and can
-- Accept (creates a real pupil — Student ID + class assignment) or Reject.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS admissions_applications (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id        uuid        NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  child_first_name text        NOT NULL,
  child_last_name  text,
  date_of_birth     date,
  parent_name      text        NOT NULL,
  parent_phone     text        NOT NULL,
  parent_email     text,
  class_id         uuid        REFERENCES classes(id) ON DELETE SET NULL,
  class_name       text,        -- denormalised so the record still shows the
                                -- class the family applied for if it's later
                                -- renamed/deleted
  message          text,
  status           text        NOT NULL DEFAULT 'pending'
                               CHECK (status IN ('pending','accepted','rejected')),
  pupil_id         uuid        REFERENCES pupils(id) ON DELETE SET NULL,
  reviewed_at      timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE admissions_applications ENABLE ROW LEVEL SECURITY;

-- Server functions write with the service-role key (bypasses RLS), so these
-- policies only guard any future direct client access. Anonymous visitors
-- never read applications (PII); only the school's admins can.
DROP POLICY IF EXISTS "staff_read_admissions" ON admissions_applications;
CREATE POLICY "staff_read_admissions"
  ON admissions_applications FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM user_roles ur
            WHERE ur.user_id = auth.uid()
              AND ur.school_id = admissions_applications.school_id
              AND ur.role IN ('principal','owner'))
  );

DROP POLICY IF EXISTS "staff_update_admissions" ON admissions_applications;
CREATE POLICY "staff_update_admissions"
  ON admissions_applications FOR UPDATE
  USING (
    EXISTS (SELECT 1 FROM user_roles ur
            WHERE ur.user_id = auth.uid()
              AND ur.school_id = admissions_applications.school_id
              AND ur.role IN ('principal','owner'))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM user_roles ur
            WHERE ur.user_id = auth.uid()
              AND ur.school_id = admissions_applications.school_id
              AND ur.role IN ('principal','owner'))
  );

CREATE INDEX IF NOT EXISTS admissions_applications_school_created_idx
  ON admissions_applications (school_id, created_at DESC);



-- =============================================================================
-- Migration 0020: Flexible payment methods + finance approval + fee credits
-- (see supabase/migrations/0020_payment_methods_credits.sql). Idempotent.
-- =============================================================================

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


-- =============================================================================
-- Migration 0021: payment reversals ledger (see supabase/migrations/0021_payment_reversals.sql)
-- =============================================================================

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
-- 0022_homework_draft_rls.sql
--
-- Fixes the homework_school_read RLS policy so that draft homework
-- (published = false) is only visible to school staff (teacher, principal,
-- owner, finance, admin, super_admin). Students and parents can only read
-- homework that has been published.
--
-- Previously, draft visibility was enforced client-side only — a student or
-- parent with a direct Supabase query could read unpublished homework. This
-- migration moves the filter into the database RLS policy so it is enforced
-- regardless of how the data is queried.
--
-- Staff (teacher/principal/owner/finance/admin/super_admin) retain full
-- access to all homework in their school, including drafts, so they can
-- review and edit unpublished assignments before publishing them.

DROP POLICY IF EXISTS "homework_school_read" ON homework;

CREATE POLICY "homework_school_read" ON homework
  FOR SELECT TO authenticated USING (
    -- The caller must be a member of the homework's school, with the same
    -- campus-scoping rules as before (staff on a specific campus see only
    -- homework for classes on their campus; owner and non-staff roles are
    -- school-wide).
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = homework.school_id
               AND (ur.role NOT IN ('principal','finance','teacher')
                    OR ur.role = 'owner'
                    OR ur.campus_id IS NULL
                    OR EXISTS (SELECT 1 FROM classes c
                               WHERE c.id = homework.class_id
                                 AND c.campus_id = ur.campus_id)))
    -- AND the homework is either published (visible to everyone in the school)
    -- OR the caller is staff (who can see drafts too).
    AND (homework.published = true
         OR EXISTS (SELECT 1 FROM user_roles ur2
                    WHERE ur2.user_id = auth.uid()
                      AND ur2.school_id = homework.school_id
                      AND ur2.role IN ('teacher','principal','owner','finance','admin','super_admin')))
  );

-- ============================================================================
-- Migration 0023: Security hardening for uncovered tables
-- ============================================================================

-- =============================================================================
-- 0023_security_hardening.sql
--
-- Security hardening for tables NOT covered by previous RLS migrations
-- (0001-0022).  These tables were created outside the migration system and
-- may carry blanket policies (USING(true) / WITH CHECK(true)) from the
-- initial database setup.
--
-- Tables addressed:
--   announcements        — school-scoped SELECT, staff INSERT, no UPDATE/DELETE
--   calendar_events      — school-scoped SELECT, staff INSERT, no UPDATE/DELETE
--   training_videos      — public SELECT (published=true only), no client writes
--   shared_library_files — authenticated SELECT, no client writes
--   help_requests        — school-scoped SELECT, no client writes (unused table)
--   reminder_log         — no policies (service-role only)
--
-- All other tables were already hardened by migrations 0001-0022 and are
-- NOT modified here.
--
-- Idempotent: uses DO blocks to drop ALL existing policies before recreating.
-- =============================================================================

-- ============================================================================
-- 1. announcements — school-scoped SELECT, staff INSERT, no UPDATE/DELETE
-- ============================================================================
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE pol RECORD;
BEGIN
  FOR pol IN SELECT policyname FROM pg_policies WHERE tablename = 'announcements' AND schemaname = 'public'
  LOOP EXECUTE format('DROP POLICY IF EXISTS %I ON public.announcements', pol.policyname);
  END LOOP;
END $$;

CREATE POLICY announcements_school_read ON public.announcements
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = announcements.school_id)
  );

CREATE POLICY announcements_staff_insert ON public.announcements
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = announcements.school_id
               AND ur.role IN ('principal', 'owner', 'teacher'))
  );

REVOKE INSERT, UPDATE, DELETE ON public.announcements FROM anon;

-- ============================================================================
-- 2. calendar_events — school-scoped SELECT, staff INSERT, no UPDATE/DELETE
-- ============================================================================
ALTER TABLE public.calendar_events ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE pol RECORD;
BEGIN
  FOR pol IN SELECT policyname FROM pg_policies WHERE tablename = 'calendar_events' AND schemaname = 'public'
  LOOP EXECUTE format('DROP POLICY IF EXISTS %I ON public.calendar_events', pol.policyname);
  END LOOP;
END $$;

CREATE POLICY calendar_events_school_read ON public.calendar_events
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = calendar_events.school_id)
  );

CREATE POLICY calendar_events_staff_insert ON public.calendar_events
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = calendar_events.school_id
               AND ur.role IN ('principal', 'owner', 'teacher'))
  );

REVOKE INSERT, UPDATE, DELETE ON public.calendar_events FROM anon;

-- ============================================================================
-- 3. training_videos — public SELECT (published=true), no client writes
-- ============================================================================
-- Platform-wide tutorial videos (no school_id).  Public read is intentional.
ALTER TABLE public.training_videos ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE pol RECORD;
BEGIN
  FOR pol IN SELECT policyname FROM pg_policies WHERE tablename = 'training_videos' AND schemaname = 'public'
  LOOP EXECUTE format('DROP POLICY IF EXISTS %I ON public.training_videos', pol.policyname);
  END LOOP;
END $$;

CREATE POLICY training_videos_public_read ON public.training_videos
  FOR SELECT USING (published = true);

REVOKE INSERT, UPDATE, DELETE ON public.training_videos FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.training_videos FROM authenticated;

-- ============================================================================
-- 4. shared_library_files — authenticated SELECT, no client writes
-- ============================================================================
-- Platform-wide shared resource library (no school_id).
ALTER TABLE public.shared_library_files ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE pol RECORD;
BEGIN
  FOR pol IN SELECT policyname FROM pg_policies WHERE tablename = 'shared_library_files' AND schemaname = 'public'
  LOOP EXECUTE format('DROP POLICY IF EXISTS %I ON public.shared_library_files', pol.policyname);
  END LOOP;
END $$;

CREATE POLICY shared_library_auth_read ON public.shared_library_files
  FOR SELECT TO authenticated USING (true);

REVOKE INSERT, UPDATE, DELETE ON public.shared_library_files FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.shared_library_files FROM authenticated;

-- ============================================================================
-- 5. help_requests — school-scoped SELECT, no client writes
-- ============================================================================
ALTER TABLE public.help_requests ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE pol RECORD;
BEGIN
  FOR pol IN SELECT policyname FROM pg_policies WHERE tablename = 'help_requests' AND schemaname = 'public'
  LOOP EXECUTE format('DROP POLICY IF EXISTS %I ON public.help_requests', pol.policyname);
  END LOOP;
END $$;

CREATE POLICY help_requests_school_read ON public.help_requests
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = help_requests.school_id)
  );

REVOKE INSERT, UPDATE, DELETE ON public.help_requests FROM anon;

-- ============================================================================
-- 6. reminder_log — no policies (service-role only)
-- ============================================================================
ALTER TABLE public.reminder_log ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE pol RECORD;
BEGIN
  FOR pol IN SELECT policyname FROM pg_policies WHERE tablename = 'reminder_log' AND schemaname = 'public'
  LOOP EXECUTE format('DROP POLICY IF EXISTS %I ON public.reminder_log', pol.policyname);
  END LOOP;
END $$;

-- No policies — service-role only.
REVOKE ALL ON public.reminder_log FROM anon;
REVOKE ALL ON public.reminder_log FROM authenticated;
-- 0026_staff_invitations.sql
-- Persistent staff invitations with email ownership verification.
--
-- Replaces the stateless invite-code system (where the role was encoded in
-- the code prefix and the browser supplied role + schoolId to the server)
-- with a DB-backed invitation record that the server validates after OTP
-- verification.  The browser is never trusted for role, school_id, or
-- campus_id — those come from this table.

CREATE TABLE IF NOT EXISTS staff_invitations (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id   UUID NOT NULL,
  campus_id   UUID,
  email       TEXT NOT NULL,
  full_name   TEXT NOT NULL,
  -- DB stores "finance" (the enum value), not "finance_staff"
  role        TEXT NOT NULL CHECK (role IN ('teacher', 'principal', 'finance')),
  invite_code TEXT NOT NULL UNIQUE,
  status      TEXT NOT NULL DEFAULT 'pending'
              CHECK (status IN ('pending', 'used', 'revoked')),
  created_by  UUID,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at  TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '7 days'),
  used_at     TIMESTAMPTZ,
  used_by     UUID
);

-- Index for fast code lookups
CREATE INDEX IF NOT EXISTS idx_staff_invitations_code
  ON staff_invitations (invite_code);

-- Index for finding pending invitations by school
CREATE INDEX IF NOT EXISTS idx_staff_invitations_school
  ON staff_invitations (school_id, status);

-- RLS: all access is server-side via the service role key.
-- No SELECT/INSERT/UPDATE/DELETE policies for anon or authenticated.
ALTER TABLE staff_invitations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON staff_invitations FROM anon, authenticated;

-- =============================================================================
-- Migration 0027: One Active Principal Per Campus
--
-- Enforces ONE active Principal per campus via a partial unique index on
-- user_roles. School-wide principals (campus_id IS NULL) are excluded.
-- Replacement is handled by DELETING the old principal's user_roles row
-- before inserting the new one (in completeStaffInviteServer). The old
-- principal's Supabase Auth account and profile remain intact — only the
-- role/school/campus authorization is removed.
-- =============================================================================

CREATE UNIQUE INDEX IF NOT EXISTS one_active_principal_per_campus
  ON user_roles (campus_id)
  WHERE role = 'principal' AND campus_id IS NOT NULL;

-- =============================================================================
-- Migration 0028: Staff Invitation Phone Column
--
-- Adds an optional phone column to staff_invitations so the principal's
-- phone (if provided during campus creation) is stored and later applied
-- to the profile when the invitation is completed.
-- =============================================================================

ALTER TABLE staff_invitations
  ADD COLUMN IF NOT EXISTS phone TEXT;

-- ===== 0033_one_time_licence.sql =====
-- =============================================================================
-- Migration 0033: One-time licence pricing model.
--
-- SchoolPay moves from monthly subscriptions to:
--   * a ONE-TIME LICENCE fee (by pupil count)
--   * year 1 of hosting / updates / support INCLUDED
--   * an ANNUAL MANAGEMENT FEE from year 2
--
-- Reuses existing columns where possible:
--   subscriptions.current_period_end = end of the included / paid support year
--   subscriptions.renews_on          = same date (kept for older UI code)
--   payments.payment_type            = still 'subscription' (revenue reports
--                                      keep working); the kind of payment
--                                      (licence / management_fee / upgrade)
--                                      is recorded in subscription_events.detail
--
-- New columns:
--   subscriptions.licence_paid_at  - when the one-time licence was paid.
--                                    NULL = licence not bought yet (trial /
--                                    payment_required / suspended flow).
--   schools.founding_member        - Founding School Program flag. Decides the
--                                    30%-off licence price SERVER-SIDE (the
--                                    client can no longer pick it).
--
-- Safe to re-run. Does not delete data.
-- =============================================================================

ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS licence_paid_at timestamptz;
ALTER TABLE schools       ADD COLUMN IF NOT EXISTS founding_member boolean NOT NULL DEFAULT false;

-- Legacy schools that were already 'active' on a paid plan under the old
-- monthly model are treated as having bought their licence now, with a fresh
-- included support year, so nobody is suddenly locked out by the change.
UPDATE subscriptions
   SET licence_paid_at    = COALESCE(licence_paid_at, updated_at, now()),
       current_period_end = (now() + interval '12 months')::date,
       renews_on          = (now() + interval '12 months')::date
 WHERE status = 'active'
   AND licence_paid_at IS NULL
   AND lower(COALESCE(plan, '')) NOT IN ('free', '');

-- Founding flag: set manually per school until a Super Admin toggle exists:
--   UPDATE schools SET founding_member = true WHERE id = '<school uuid>';

-- 0034_school_applications.sql
-- ============================================================================
-- 0034_school_applications.sql
--
-- Stores everything a school submits at sign-up in a real table (previously the
-- CAC/MOE details only lived in the owner's auth user_metadata), and tracks the
-- review status so the owner can see it after logging in.
--
-- Also makes the `school-documents` bucket PRIVATE: CAC certificates and MOE
-- approvals were readable by anyone holding the URL. Admins now view them
-- through short-lived signed URLs generated server-side.
--
-- Idempotent. Writes happen server-side (service role); clients get SELECT only.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.school_applications (
  school_id            uuid PRIMARY KEY REFERENCES public.schools(id) ON DELETE CASCADE,
  owner_user_id        uuid,
  owner_name           text,
  owner_phone          text,
  state                text,
  school_type          text CHECK (school_type IS NULL OR school_type IN ('primary','secondary','combined')),
  structure            text NOT NULL DEFAULT 'single' CHECK (structure IN ('single','multi')),
  existing_website_url text,
  estimated_pupils     integer,
  cac_number           text,
  cac_document_path    text,
  moe_number           text,
  moe_document_path    text,
  terms_accepted_at    timestamptz,
  review_status        text NOT NULL DEFAULT 'submitted'
                       CHECK (review_status IN ('submitted','in_review','approved','provisional','rejected')),
  review_note          text,
  reviewed_by          uuid,
  reviewed_at          timestamptz,
  submitted_at         timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.school_applications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS school_applications_read ON public.school_applications;
CREATE POLICY school_applications_read ON public.school_applications
  FOR SELECT TO authenticated
  USING (
    owner_user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid() AND ur.role IN ('super_admin','admin')
    )
  );

REVOKE INSERT, UPDATE, DELETE ON public.school_applications FROM anon, authenticated;
REVOKE ALL ON public.school_applications FROM anon;

-- Backfill: schools that registered before this table existed.
INSERT INTO public.school_applications (school_id, owner_user_id, estimated_pupils, review_status, submitted_at, reviewed_at)
SELECT s.id, s.created_by, s.pupil_cap,
       CASE s.status WHEN 'active' THEN 'approved' WHEN 'rejected' THEN 'rejected' ELSE 'submitted' END,
       s.created_at,
       CASE WHEN s.status IN ('active','rejected') THEN s.created_at END
FROM public.schools s
WHERE NOT EXISTS (SELECT 1 FROM public.school_applications a WHERE a.school_id = s.id);

-- Private bucket for verification documents.
UPDATE storage.buckets SET public = false WHERE id = 'school-documents';

-- 0035_owner_is_principal.sql
-- 0035: remember at sign-up that the owner also acts as principal.
ALTER TABLE public.school_applications
  ADD COLUMN IF NOT EXISTS owner_is_principal boolean NOT NULL DEFAULT false;
-- Exam approval: teachers submit, the principal reviews and approves.
ALTER TABLE public.exams
  ADD COLUMN IF NOT EXISTS submitted_at timestamptz,
  ADD COLUMN IF NOT EXISTS approved_by uuid,
  ADD COLUMN IF NOT EXISTS approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS approval_note text;
-- Exams that already went live before this rule count as approved.
UPDATE public.exams SET approved_at = coalesce(approved_at, now())
  WHERE status IN ('scheduled','active','closed') AND approved_at IS NULL;
-- Sections: a combined school splits into a Primary and a Secondary section.
-- A section is a campus, so the existing campus isolation (RLS) applies.
-- The Primary section is led by a Head Teacher (a campus-scoped principal row).
ALTER TABLE public.campuses ADD COLUMN IF NOT EXISTS section text
  CHECK (section IS NULL OR section IN ('primary','secondary'));
-- AI tiers: every school gets the free-model assistant; schools that pay the
-- optional AI add-on switch to the paid model. 'ai_choice' lets a premium
-- school prefer Google Gemini instead.
ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS ai_plan text NOT NULL DEFAULT 'free' CHECK (ai_plan IN ('free','premium')),
  ADD COLUMN IF NOT EXISTS ai_choice text NOT NULL DEFAULT 'auto' CHECK (ai_choice IN ('auto','gemini')),
  ADD COLUMN IF NOT EXISTS ai_premium_until timestamptz;
-- Pupils register with their own email (usually Gmail). A forgotten password is
-- reset only after the class teacher approves the pupil's request; the reset
-- link then goes to the pupil's own mailbox. Teachers never see or set passwords.
ALTER TABLE public.pupils ADD COLUMN IF NOT EXISTS student_email text;

CREATE TABLE IF NOT EXISTS public.password_reset_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  pupil_id uuid NOT NULL REFERENCES public.pupils(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','declined')),
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_by uuid,
  decided_at timestamptz
);
CREATE INDEX IF NOT EXISTS password_reset_requests_pupil_idx ON public.password_reset_requests (pupil_id, status);
-- Service role only: no policies, so no browser access.
ALTER TABLE public.password_reset_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.password_reset_requests FROM anon, authenticated;
-- Class notes get their own bucket (the private school-documents bucket holds
-- verification papers). Size and type limits are enforced by storage itself.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'school-notes', 'school-notes', true, 5242880,
  ARRAY['application/pdf','image/png','image/jpeg','image/webp','text/plain',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation']
)
ON CONFLICT (id) DO UPDATE SET file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;
-- Custom school domains: connection status, unique per domain, and requests for
-- schools that want us to buy/register a domain for them.
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS custom_domain_status text NOT NULL DEFAULT 'none'
  CHECK (custom_domain_status IN ('none','pending','active'));
CREATE UNIQUE INDEX IF NOT EXISTS schools_custom_domain_unique ON public.schools (lower(custom_domain)) WHERE custom_domain IS NOT NULL AND custom_domain <> '';

CREATE TABLE IF NOT EXISTS public.domain_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  wanted_name text NOT NULL,
  note text,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','in_progress','done')),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.domain_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.domain_requests FROM anon, authenticated;
-- Public school website content (About, contact and programme text).
alter table public.school_homepage_settings
  add column if not exists email text,
  add column if not exists working_hours text,
  add column if not exists about text,
  add column if not exists vision text,
  add column if not exists mission text,
  add column if not exists core_values text,
  add column if not exists curriculum text;
-- Saved chats for the Principal / Teacher AI assistant (history + survives reload).
create table if not exists public.staff_ai_chats (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  user_id uuid not null,
  title text not null default 'New chat',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists staff_ai_chats_user_idx on public.staff_ai_chats (user_id, updated_at desc);

create table if not exists public.staff_ai_messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.staff_ai_chats (id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null default '',
  status text not null default 'done' check (status in ('pending','done','error')),
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists staff_ai_messages_chat_idx on public.staff_ai_messages (chat_id, created_at);

-- Server-only tables: no policies, accessed with the service role.
alter table public.staff_ai_chats enable row level security;
alter table public.staff_ai_messages enable row level security;
-- Remember whether a school's payout account was created with a test or live Paystack key.
-- A test subaccount does not exist on the live key, so it must be reconnected after going live.
alter table public.schools add column if not exists paystack_mode text;
update public.schools set paystack_mode = 'test' where paystack_subaccount_code is not null and paystack_mode is null;
-- Parents have a user_roles row with no school_id, so the school-wide read
-- policies never matched them: the parent "School life" tabs (house,
-- calendar, homework) and class names came back empty. Give parents read
-- access to their own child's school data, through pupils.parent_id.

create policy houses_parent_read on public.houses for select
  using (exists (select 1 from public.pupils p where p.parent_id = auth.uid() and p.school_id = houses.school_id));

create policy classes_parent_read on public.classes for select
  using (exists (select 1 from public.pupils p where p.parent_id = auth.uid() and p.school_id = classes.school_id));

create policy calendar_events_parent_read on public.calendar_events for select
  using (exists (select 1 from public.pupils p where p.parent_id = auth.uid() and p.school_id = calendar_events.school_id));

create policy subjects_parent_read on public.subjects for select
  using (exists (select 1 from public.pupils p where p.parent_id = auth.uid() and p.school_id = subjects.school_id));

create policy homework_parent_read on public.homework for select
  using (
    published = true
    and exists (
      select 1 from public.pupils p
      where p.parent_id = auth.uid()
        and p.school_id = homework.school_id
        and (homework.class_id is null or homework.class_id = p.class_id)
    )
  );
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
-- Optional fee items (e.g. school uniform): compulsory items bill every term,
-- optional ones only when the parent chooses them.
alter table public.fee_structures add column if not exists optional boolean not null default false;

create table if not exists public.fee_selections (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  pupil_id uuid not null references public.pupils(id) on delete cascade,
  fee_structure_id uuid not null references public.fee_structures(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (pupil_id, fee_structure_id)
);
alter table public.fee_selections enable row level security;
create policy fee_selections_parent_read on public.fee_selections for select
  using (exists (select 1 from public.pupils p where p.id = fee_selections.pupil_id and p.parent_id = auth.uid()));
create policy fee_selections_staff_read on public.fee_selections for select
  using (exists (select 1 from public.user_roles ur where ur.user_id = auth.uid()
    and ur.school_id = fee_selections.school_id and ur.role in ('owner','principal','finance')));
-- Platform bank-transfer option for schools paying the licence / management fee.
-- Off by default: schools then only see Paystack. Read/written by the service role only.
create table if not exists public.platform_payment_settings (
  id int primary key default 1 check (id = 1),
  transfer_enabled boolean not null default false,
  bank_name text,
  account_number text,
  account_name text,
  instructions text,
  updated_at timestamptz not null default now()
);
insert into public.platform_payment_settings (id) values (1) on conflict do nothing;
alter table public.platform_payment_settings enable row level security;
