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
