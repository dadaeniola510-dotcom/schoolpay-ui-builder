-- ============================================================================
-- 0017_group3_student_data_rls.sql
-- Group 3: Student Data Tables RLS Migration
--
-- Tables: attendance, homework_submissions, house_points, notes,
--         past_questions, terms
--
-- Design principles:
--   - TO authenticated (never public) — anon excluded
--   - No USING(true) / WITH CHECK(true)
--   - No client writes (all tables are read-only from client or unused)
--   - Campus scoping for staff where class_id exists (attendance, notes)
--   - Parent access through pupils.parent_id
--   - Super_admin/admin platform-wide for admin library (notes, past_questions)
--   - No new SECURITY DEFINER functions
--   - homework_submissions, house_points: no policies (service-role only, unused)
-- ============================================================================

-- ============================================================================
-- 1. DROP EXISTING POLICIES (12 blanket)
-- ============================================================================

DROP POLICY IF EXISTS auth_read ON public.attendance;
DROP POLICY IF EXISTS auth_write ON public.attendance;

DROP POLICY IF EXISTS auth_read ON public.homework_submissions;
DROP POLICY IF EXISTS auth_write ON public.homework_submissions;

DROP POLICY IF EXISTS auth_read ON public.house_points;
DROP POLICY IF EXISTS auth_write ON public.house_points;

DROP POLICY IF EXISTS auth_read ON public.notes;
DROP POLICY IF EXISTS auth_write ON public.notes;

DROP POLICY IF EXISTS auth_read ON public.past_questions;
DROP POLICY IF EXISTS auth_write ON public.past_questions;

DROP POLICY IF EXISTS auth_read ON public.terms;
DROP POLICY IF EXISTS auth_write ON public.terms;

-- ============================================================================
-- 2. REVOKE ANON WRITE ACCESS (defense in depth)
-- ============================================================================

REVOKE INSERT, UPDATE, DELETE ON public.attendance FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.homework_submissions FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.house_points FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.notes FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.past_questions FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.terms FROM anon;

-- ============================================================================
-- 3. attendance — SELECT only (parents: children only; staff: school+campus)
-- ============================================================================

CREATE POLICY attendance_read
  ON public.attendance
  FOR SELECT TO authenticated
  USING (
    -- Staff: owner, principal (school-scoped, campus check through class_id)
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.school_id = attendance.school_id
        AND ur.role IN ('owner', 'principal')
        AND (
          ur.role = 'owner'
          OR ur.campus_id IS NULL
          OR attendance.class_id IS NULL
          OR EXISTS (
            SELECT 1 FROM public.classes c
            WHERE c.id = attendance.class_id
              AND c.campus_id = ur.campus_id
          )
        )
    )
    OR
    -- Parents: only their children's attendance
    EXISTS (
      SELECT 1 FROM public.pupils p
      WHERE p.parent_id = auth.uid()
        AND p.id = attendance.pupil_id
    )
  );

-- No INSERT/UPDATE/DELETE policy — no client writes exist

-- ============================================================================
-- 4. homework_submissions — NO policies (service-role only, unused table)
-- ============================================================================

-- ============================================================================
-- 5. house_points — NO policies (service-role only, unused table)
-- ============================================================================

-- ============================================================================
-- 6. notes — SELECT only (staff+students school-scoped; admin platform-wide)
-- ============================================================================

CREATE POLICY notes_read
  ON public.notes
  FOR SELECT TO authenticated
  USING (
    -- School staff + students: school-scoped with campus check
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.school_id = notes.school_id
        AND ur.role IN ('owner', 'principal', 'teacher', 'student')
        AND (
          ur.role NOT IN ('principal', 'teacher')
          OR ur.campus_id IS NULL
          OR notes.class_id IS NULL
          OR EXISTS (
            SELECT 1 FROM public.classes c
            WHERE c.id = notes.class_id
              AND c.campus_id = ur.campus_id
          )
        )
    )
    OR
    -- Platform admin: all notes (admin library)
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role IN ('super_admin', 'admin')
    )
  );

-- No INSERT/UPDATE/DELETE policy — no client writes exist

-- ============================================================================
-- 7. past_questions — SELECT only (school-scoped; admin platform-wide)
-- ============================================================================

CREATE POLICY past_questions_read
  ON public.past_questions
  FOR SELECT TO authenticated
  USING (
    -- School users: school-scoped
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.school_id = past_questions.school_id
        AND ur.role IN ('owner', 'principal', 'teacher', 'student')
    )
    OR
    -- Platform admin: all past questions (admin library)
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role IN ('super_admin', 'admin')
    )
  );

-- No INSERT/UPDATE/DELETE policy — no client writes exist

-- ============================================================================
-- 8. terms — SELECT only (all school users + parents with children)
-- ============================================================================

CREATE POLICY terms_read
  ON public.terms
  FOR SELECT TO authenticated
  USING (
    -- School users with a user_roles row for the school
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.school_id = terms.school_id
    )
    OR
    -- Parents with children in the school (may lack user_roles for that school)
    EXISTS (
      SELECT 1 FROM public.pupils p
      WHERE p.parent_id = auth.uid()
        AND p.school_id = terms.school_id
    )
  );

-- No INSERT/UPDATE/DELETE policy — terms management not implemented
