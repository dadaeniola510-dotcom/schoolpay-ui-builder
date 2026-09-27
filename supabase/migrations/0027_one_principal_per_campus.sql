-- 0027_one_principal_per_campus.sql
--
-- Enforces ONE active Principal per campus via a partial unique index on
-- user_roles.  School-wide principals (campus_id IS NULL) are excluded —
-- they cover all campuses and are intentionally NOT constrained.
--
-- The index prevents two user_roles rows with role='principal' from sharing
-- the same non-null campus_id.  When replacing a principal, the old
-- principal's user_roles row is DELETED (in completeStaffInviteServer) BEFORE
-- the new principal's user_roles row is inserted, so the index never blocks
-- a legitimate replacement.  The old principal's Supabase Auth account and
-- profile remain intact — only the role/school/campus authorization is removed.
--
-- Idempotent.

CREATE UNIQUE INDEX IF NOT EXISTS one_active_principal_per_campus
  ON user_roles (campus_id)
  WHERE role = 'principal' AND campus_id IS NOT NULL;
