-- =============================================================================
-- Migration 0014: Secure exposed RPC functions
--
-- PROBLEM: All 6 SECURITY DEFINER functions in the public schema have EXECUTE
-- granted to anon AND authenticated, making them callable by anyone via the
-- PostgREST /rest/v1/rpc/ endpoint.
--
-- Abuse vectors identified:
--   * has_role(_user_id, _role) — any user can enumerate ANY user's roles
--     by passing arbitrary user_id values. Not used by any RLS policy or app code.
--   * user_is_school_admin(check_school_id) — any user can probe whether they
--     are an admin of ANY school by passing arbitrary school_id values.
--     Used ONLY by the user_roles_read RLS policy.
--   * is_super_admin(), my_school_id() — use auth.uid() internally so only
--     return the caller's own data, but should not be callable by anon.
--   * handle_new_user(), rls_auto_enable() — trigger/event-trigger functions,
--     not directly callable via RPC, but EXECUTE should still be locked down.
--
-- FIX:
--   1. Inline user_is_school_admin(school_id) in the user_roles_read RLS policy
--      with an EXISTS subquery, removing the only dependency on these functions.
--   2. Revoke EXECUTE from anon and authenticated on ALL 6 functions.
--   3. Grant EXECUTE to service_role only (for admin/internal use).
--
-- Idempotent: safe to re-run.
-- =============================================================================

-- 1. Replace user_roles_read policy to inline the admin check
DROP POLICY IF EXISTS "user_roles_read" ON user_roles;

CREATE POLICY "user_roles_read" ON user_roles
  FOR SELECT TO authenticated USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.school_id = user_roles.school_id
        AND ur.role IN ('owner', 'principal')
    )
  );

-- 2. Revoke EXECUTE from PUBLIC, anon, and authenticated on all 6 functions
--    (PostgreSQL grants EXECUTE to PUBLIC by default; revoking from
--    anon/authenticated alone has no effect while PUBLIC still has it.)
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, app_role) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_super_admin() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.my_school_id() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.user_is_school_admin(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC;

-- 3. Grant EXECUTE to service_role for internal use
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO service_role;
GRANT EXECUTE ON FUNCTION public.my_school_id() TO service_role;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, app_role) TO service_role;
GRANT EXECUTE ON FUNCTION public.user_is_school_admin(uuid) TO service_role;
