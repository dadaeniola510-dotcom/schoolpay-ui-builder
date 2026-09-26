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
