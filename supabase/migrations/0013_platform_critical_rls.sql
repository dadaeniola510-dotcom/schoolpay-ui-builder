-- =============================================================================
-- Migration 0013: Replace blanket auth_read/auth_write with scoped RLS on the
-- 4 platform-critical tables (super_admins, subscriptions, profiles, audit_log).
--
-- PROBLEM: These tables still carry the original blanket policies:
--   auth_read  (FOR SELECT USING true) — any authenticated user reads everything.
--   auth_write (FOR ALL USING true WITH CHECK true) — any authenticated user
--              can INSERT/UPDATE/DELETE any row.
-- This is a platform-integrity and billing-data breach.
--
-- VERIFIED BEFORE WRITING THIS MIGRATION:
--   * RLS is ENABLED on all 4 tables (relrowsecurity = true).
--   * Existing policies are exactly: auth_read (SELECT, qual=true) and
--     auth_write (ALL, qual=true, with_check=true) on every table.
--   * Every write path in the codebase uses the service-role client (svcClient)
--     which bypasses RLS — no legitimate direct client writes exist.
--   * Client reads are limited to specific hooks used by specific roles.
--
-- APPROACH:
--   * Drop auth_read and auth_write on all 4 tables.
--   * Create scoped SELECT policies. No INSERT/UPDATE/DELETE policies —
--     client writes are fully blocked; all writes go through service role.
--   * The handle_new_user trigger on profiles is SECURITY DEFINER (bypasses RLS).
--
-- Idempotent: safe to re-run. Drops by name before recreating.
-- =============================================================================

-- ---------------------------------------------------------------- super_admins
ALTER TABLE super_admins ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "auth_read"  ON super_admins;
DROP POLICY IF EXISTS "auth_write" ON super_admins;
DROP POLICY IF EXISTS "super_admins_read" ON super_admins;

-- READ: only platform super_admin / admin roles.
-- Writes: service-role only (admin.server.ts, gated by requireSuperAdmin).
CREATE POLICY "super_admins_read" ON super_admins
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.role IN ('super_admin', 'admin'))
  );

-- ---------------------------------------------------------------- subscriptions
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "auth_read"  ON subscriptions;
DROP POLICY IF EXISTS "auth_write" ON subscriptions;
DROP POLICY IF EXISTS "subscriptions_read" ON subscriptions;

-- READ: owner/principal for their own school; platform admins for all.
-- finance is intentionally EXCLUDED — no finance route reads subscriptions.
-- Verified: useSchoolSubscription() is called only from owner/principal routes.
-- Writes: service-role only (approve.server.ts, paystack.server.ts,
--         subscription-lifecycle.server.ts).
CREATE POLICY "subscriptions_read" ON subscriptions
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = subscriptions.school_id
               AND ur.role IN ('owner', 'principal'))
    OR EXISTS (SELECT 1 FROM user_roles ur
               WHERE ur.user_id = auth.uid()
                 AND ur.role IN ('super_admin', 'admin'))
  );

-- ---------------------------------------------------------------- profiles
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "auth_read"  ON profiles;
DROP POLICY IF EXISTS "auth_write" ON profiles;
DROP POLICY IF EXISTS "profiles_read" ON profiles;

-- READ: any user reads their own profile; owner/principal read profiles in
-- their school (for staff management); platform admins read any.
-- teachers/finance/students/parents see ONLY their own profile (id = auth.uid()).
-- Verified: useSchoolStaff() is called only from owner/principal routes.
--           No teacher/finance/student/parent route reads profiles directly.
-- Writes: service-role only (admin, invite, register, student, staff,
--         teacher-assignments servers) + handle_new_user trigger (SECURITY DEFINER).
CREATE POLICY "profiles_read" ON profiles
  FOR SELECT TO authenticated USING (
    id = auth.uid()
    OR EXISTS (SELECT 1 FROM user_roles ur
               WHERE ur.user_id = auth.uid()
                 AND ur.school_id = profiles.school_id
                 AND ur.role IN ('owner', 'principal'))
    OR EXISTS (SELECT 1 FROM user_roles ur
               WHERE ur.user_id = auth.uid()
                 AND ur.role IN ('super_admin', 'admin'))
  );

-- ---------------------------------------------------------------- audit_log
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "auth_read"  ON audit_log;
DROP POLICY IF EXISTS "auth_write" ON audit_log;
DROP POLICY IF EXISTS "audit_log_read" ON audit_log;

-- READ: platform admins see all; owner/principal/finance see only their
-- school's records. School users never see rows where school_id IS NULL
-- (those are platform-level and only visible to admins).
-- Writes: service-role only (manual-payments.server.ts, gated by requireFeeManager).
CREATE POLICY "audit_log_read" ON audit_log
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.role IN ('super_admin', 'admin'))
    OR EXISTS (SELECT 1 FROM user_roles ur
               WHERE ur.user_id = auth.uid()
                 AND ur.school_id = audit_log.school_id
                 AND ur.role IN ('owner', 'principal', 'finance'))
  );

-- =============================================================================
-- VERIFICATION CHECKLIST (run after applying):
--   1. No blanket USING(true) / WITH CHECK(true) remains on any of the 4 tables.
--   2. anon SELECT/INSERT/UPDATE/DELETE → denied on all 4.
--   3. Direct client writes → denied on all 4 (no write policies).
--   4. Teacher from school A → cannot read school B's subscriptions/audit_log,
--      cannot read other users' profiles (only own).
--   5. Student → reads only own profile; no access to other tables.
--   6. Parent → reads only own profile; no access to other tables.
--   7. Owner/Principal → reads own school's subscriptions/audit_log/profiles.
--   8. Finance → reads own school's audit_log; NO subscriptions access.
--   9. Admin/super_admin → platform-level read on all 4.
--  10. Existing server-side workflows still work (service role bypasses RLS).
-- =============================================================================
