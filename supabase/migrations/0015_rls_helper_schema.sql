-- =============================================================================
-- Migration 0015: Move RLS helper functions to non-exposed schema
--
-- PROBLEM: Migration 0014 inlined the user_is_school_admin() call in the
-- user_roles_read RLS policy, causing infinite recursion (the policy queries
-- user_roles, which triggers the policy, which queries user_roles...).
--
-- The original user_is_school_admin() was SECURITY DEFINER (bypasses RLS) so
-- it broke the recursion chain. But the function was in the public schema and
-- callable via PostgREST RPC — an enumeration vector.
--
-- FIX:
--   1. Create a non-exposed schema `rls` (PostgREST only exposes `public`).
--   2. Move the RLS helper functions used by policies to the `rls` schema.
--   3. Revert user_roles_read to use rls.user_is_school_admin() (SECURITY DEFINER,
--      breaks recursion, not exposed via RPC).
--   4. Grant EXECUTE on rls schema functions to authenticated (needed for RLS
--      policy evaluation) — these are NOT callable via PostgREST RPC.
--   5. The public schema functions remain with EXECUTE revoked from anon/auth.
--
-- Idempotent: safe to re-run.
-- =============================================================================

-- 1. Create non-exposed schema for RLS helper functions
CREATE SCHEMA IF NOT EXISTS rls;

-- 2. Create RLS helper functions in the rls schema (not exposed via PostgREST)
CREATE OR REPLACE FUNCTION rls.is_school_admin(check_school_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.school_id = check_school_id
      AND ur.role IN ('owner', 'principal')
  );
$$;

-- 3. Revert user_roles_read to use the SECURITY DEFINER function (breaks recursion)
DROP POLICY IF EXISTS "user_roles_read" ON user_roles;

CREATE POLICY "user_roles_read" ON user_roles
  FOR SELECT TO authenticated USING (
    user_id = auth.uid()
    OR rls.is_school_admin(school_id)
  );

-- 4. Grant EXECUTE on rls schema functions to authenticated only (for RLS evaluation)
--    Revoke from PUBLIC first (PostgreSQL grants EXECUTE to PUBLIC by default).
GRANT USAGE ON SCHEMA rls TO authenticated;
REVOKE EXECUTE ON FUNCTION rls.is_school_admin(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION rls.is_school_admin(uuid) TO authenticated;

-- 5. Revoke EXECUTE on the old public.user_is_school_admin from everyone
--    (kept for reference but no longer used by any policy)
REVOKE EXECUTE ON FUNCTION public.user_is_school_admin(uuid) FROM PUBLIC, anon, authenticated, service_role;
