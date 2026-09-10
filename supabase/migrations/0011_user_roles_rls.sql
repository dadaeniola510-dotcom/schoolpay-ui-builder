-- =============================================================================
-- Migration 0011: Tighten user_roles RLS  (APPLY THIS BEFORE 0010_multi_campus)
--
-- PROBLEM: user_roles still carries the original blanket policies from the
-- base schema:
--   auth_read  -> FOR SELECT ... USING (true)
--   auth_write -> FOR ALL    ... USING (true) WITH CHECK (true)
-- These were the exact pattern 0007 swept off the other 7 multi-tenant tables
-- and 0009 swept off schools — but user_roles was missed. It is the worst
-- version of the problem: every other table's RLS trusts user_roles to decide
-- who is staff at which school, yet right now ANY authenticated user can read
-- every role mapping in the platform AND insert/update/delete any user_roles
-- row — i.e. any signed-in user can grant themselves 'owner' at any school.
--
-- FIX: replace the blanket policies with the minimum the client actually needs.
--
-- WRITE MODEL (verified in code — every write below bypasses RLS):
--   • handle_new_user() trigger ........ SECURITY DEFINER (runs as superuser)
--   • register.server.ts ................ svcClient()  (SERVICE_ROLE_KEY)
--   • invite.server.ts .................. svcClient()
--   • staff.server.ts ................... svcClient()
--   • student.server.ts ................. svcClient()
--   • admin.server.ts ................... svcClient()
--   • teacher-assignments.server.ts ..... svcClient()  (delete on unassign/cleanup)
--   • campus.server.ts ................... svcClient()  (campus_id assignment)
-- No client-side code writes to user_roles. Therefore NO INSERT/UPDATE/DELETE
-- policies are created for the client — their absence denies all client
-- writes. The service role still bypasses RLS, so every flow above keeps
-- working unchanged.
--
-- READ MODEL (client, needs RLS allow):
--   • A user reads their OWN row — auth-context.tsx + useMySchool
--     (both filter .eq("user_id", userId)).
--   • Owner/Principal read ALL rows for their school — useSchoolStaff, used
--     only on owner/principal dashboards (dashboard.owner.*, principal.*).
--
-- The school-admin check goes through a SECURITY DEFINER function so the
-- policy never subqueries user_roles under its own RLS (avoids recursion).
--
-- Idempotent: safe to re-run.
-- =============================================================================

-- ---------------------------------------------------------------- 1. Helper
-- Returns true if the current user is an owner or principal of check_school_id.
-- SECURITY DEFINER => runs as the function owner (postgres, a superuser),
-- so the inner read of user_roles bypasses RLS — no self-recursion.
-- auth.uid() still resolves to the calling user inside a SECURITY DEFINER fn.
CREATE OR REPLACE FUNCTION public.user_is_school_admin(check_school_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.school_id = check_school_id
      AND ur.role IN ('owner','principal')
  );
$$;

-- ---------------------------------------------------------------- 2. Ensure RLS on
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------- 3. Drop the blanket policies
DROP POLICY IF EXISTS "auth_read"  ON public.user_roles;
DROP POLICY IF EXISTS "auth_write" ON public.user_roles;

-- ---------------------------------------------------------------- 4. SELECT policy
-- A user can read their own row(s) (covers parents/admins whose school_id is
-- NULL) and, if they are owner/principal of a school, every user_roles row
-- belonging to that school (staff management).
CREATE POLICY "user_roles_read" ON public.user_roles
  FOR SELECT TO authenticated USING (
    user_id = auth.uid()
    OR public.user_is_school_admin(user_roles.school_id)
  );

-- ---------------------------------------------------------------- 5. No write policies
-- INSERT / UPDATE / DELETE have NO policy, so the client is denied all writes.
-- All legitimate writes use the service role (bypasses RLS) — see header.
-- Do NOT add client write policies here; route any new write through a
-- service-role server function that first verifies the caller's authority
-- (e.g. requireSchoolAdmin / requireSuperAdmin).

-- =============================================================================
-- VERIFICATION (run after applying, in the SQL Editor):
--
-- (a) Confirm the blanket policies are gone:
--     SELECT polname, polcmd, pg_get_expr(polqual, polrelid) AS using_expr
--     FROM pg_policy JOIN pg_class c ON c.oid = polrelid
--     WHERE c.relname = 'user_roles';
--     -- Should show only 'user_roles_read' (SELECT).
--
-- (b) As a non-owner (e.g. a parent or a teacher) via the client/RLS:
--     they can only see rows where user_id = their own id. A row belonging
--     to another school's owner must NOT appear.
--
-- (c) A client INSERT/UPDATE/DELETE attempt should be rejected with a
--     row-level-security / permission error (no matching policy).
-- =============================================================================
