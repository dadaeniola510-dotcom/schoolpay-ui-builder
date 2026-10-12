-- ============================================================================
-- 0029_exam_campus_rls.sql  (CORRECTED — review v2)
-- Make the Exam/CBT architecture campus-aware and secure.
--
-- PRINCIPLES (follows the established migration 0010 pattern):
--   - Owner: school-wide access across all campuses (including NULL-campus exams).
--   - School-wide Principal/Teacher (campus_id IS NULL): school-wide access
--     to all exams, including NULL-campus exams. This is the same pattern
--     used by every other campus-scoped table in migration 0010
--     (pupils, classes, invoices, payments, homework).
--   - Campus-restricted Principal/Teacher (campus_id IS NOT NULL): own campus
--     only. Cannot access NULL-campus exams or other campuses' exams.
--   - Super_admin/admin: all exams (platform-wide).
--   - Student/parent policies from 0018a/0018b are preserved.
--   - No USING(true) / WITH CHECK(true).
--   - NULL-campus exams are handled intentionally: school-wide staff and
--     owners can access them; campus-restricted staff cannot. The
--     validate_exam_campus_class trigger auto-derives campus_id from the
--     class when one is assigned, and createExamServer requires a campus,
--     so NULL-campus exams are a legacy/test-only state.
-- ============================================================================

-- ============================================================================
-- HELPER: staff_exam_access(exam_id)
-- Returns true if the current user has staff-level access to the given exam,
-- scoped by campus. Used by child-table RLS policies to avoid repeating the
-- join-and-campus-check inline.
--
-- Pattern (identical to migration 0010's RLS policies):
--   ur.role = 'owner'
--   OR (ur.role IN ('principal', 'teacher')
--       AND (ur.campus_id IS NULL              -- school-wide staff
--            OR (e.campus_id IS NOT NULL AND e.campus_id = ur.campus_id)))
-- ============================================================================

CREATE OR REPLACE FUNCTION rls.staff_exam_access(check_exam_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.exams e
    JOIN public.user_roles ur ON ur.school_id = e.school_id
    WHERE e.id = check_exam_id
      AND ur.user_id = auth.uid()
      AND (
        ur.role = 'owner'
        OR (
          ur.role IN ('principal', 'teacher')
          AND (
            ur.campus_id IS NULL
            OR (e.campus_id IS NOT NULL AND e.campus_id = ur.campus_id)
          )
        )
      )
  )
  OR EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role IN ('super_admin', 'admin')
  );
$$;

GRANT EXECUTE ON FUNCTION rls.staff_exam_access(uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION rls.staff_exam_access(uuid) FROM PUBLIC;

-- ============================================================================
-- DROP OLD STAFF/PARENT POLICIES
-- (student policies from 0018a/0018b are preserved — NOT dropped here)
-- ============================================================================

DROP POLICY IF EXISTS exams_staff_manage ON public.exams;
DROP POLICY IF EXISTS exams_parent_read ON public.exams;

DROP POLICY IF EXISTS exam_questions_staff_manage ON public.exam_questions;

DROP POLICY IF EXISTS exam_options_staff_read ON public.exam_options;
DROP POLICY IF EXISTS exam_options_staff_write ON public.exam_options;

DROP POLICY IF EXISTS exam_assignments_staff_manage ON public.exam_assignments;

DROP POLICY IF EXISTS exam_attempts_staff_read ON public.exam_attempts;
DROP POLICY IF EXISTS exam_attempts_parent_read ON public.exam_attempts;

DROP POLICY IF EXISTS exam_answers_staff_read ON public.exam_answers;

-- exam_results_read is a combined policy (student + parent + staff) from 0018b
DROP POLICY IF EXISTS exam_results_read ON public.exam_results;
DROP POLICY IF EXISTS exam_results_staff_insert ON public.exam_results;
DROP POLICY IF EXISTS exam_results_staff_update ON public.exam_results;

-- exam_events_read is a combined policy (staff + student) from 0018b
DROP POLICY IF EXISTS exam_events_read ON public.exam_events;

-- ============================================================================
-- RECREATE STAFF POLICIES WITH CAMPUS SCOPING
-- ============================================================================

-- ---------------------------------------------------------------------------
-- exams: staff manage (campus-scoped per 0010 pattern)
-- Owner = school-wide; school-wide Principal/Teacher = school-wide;
-- campus-restricted Principal/Teacher = own campus only.
-- ---------------------------------------------------------------------------

CREATE POLICY exams_staff_manage
  ON public.exams
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.school_id = exams.school_id
        AND (
          ur.role = 'owner'
          OR (
            ur.role IN ('principal', 'teacher')
            AND (
              ur.campus_id IS NULL
              OR (exams.campus_id IS NOT NULL AND exams.campus_id = ur.campus_id)
            )
          )
        )
    )
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role IN ('super_admin', 'admin')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.school_id = exams.school_id
        AND (
          ur.role = 'owner'
          OR (
            ur.role IN ('principal', 'teacher')
            AND (
              ur.campus_id IS NULL
              OR (exams.campus_id IS NOT NULL AND exams.campus_id = ur.campus_id)
            )
          )
        )
    )
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role IN ('super_admin', 'admin')
    )
  );

-- ---------------------------------------------------------------------------
-- exams: parent read (recreated — was dropped but not recreated in v1)
-- Derived from the original 0018 exams_parent_read policy.
-- Parents see published-result exams for their children's school.
-- ---------------------------------------------------------------------------

CREATE POLICY exams_parent_read
  ON public.exams
  FOR SELECT TO authenticated
  USING (
    results_published = true
    AND EXISTS (
      SELECT 1 FROM public.pupils p
      WHERE p.parent_id = auth.uid()
        AND p.school_id = exams.school_id
    )
  );

-- ---------------------------------------------------------------------------
-- exam_questions: staff manage via parent exam campus
-- ---------------------------------------------------------------------------

CREATE POLICY exam_questions_staff_manage
  ON public.exam_questions
  FOR ALL TO authenticated
  USING (rls.staff_exam_access(exam_questions.exam_id))
  WITH CHECK (rls.staff_exam_access(exam_questions.exam_id));

-- ---------------------------------------------------------------------------
-- exam_options: staff read + write via question → exam campus
-- ---------------------------------------------------------------------------

CREATE POLICY exam_options_staff_read
  ON public.exam_options
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.exam_questions q
      WHERE q.id = exam_options.question_id
        AND rls.staff_exam_access(q.exam_id)
    )
  );

CREATE POLICY exam_options_staff_write
  ON public.exam_options
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.exam_questions q
      WHERE q.id = exam_options.question_id
        AND rls.staff_exam_access(q.exam_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.exam_questions q
      WHERE q.id = exam_options.question_id
        AND rls.staff_exam_access(q.exam_id)
    )
  );

-- ---------------------------------------------------------------------------
-- exam_assignments: staff manage via parent exam campus
-- ---------------------------------------------------------------------------

CREATE POLICY exam_assignments_staff_manage
  ON public.exam_assignments
  FOR ALL TO authenticated
  USING (rls.staff_exam_access(exam_assignments.exam_id))
  WITH CHECK (rls.staff_exam_access(exam_assignments.exam_id));

-- ---------------------------------------------------------------------------
-- exam_attempts: staff read via parent exam campus
-- ---------------------------------------------------------------------------

CREATE POLICY exam_attempts_staff_read
  ON public.exam_attempts
  FOR SELECT TO authenticated
  USING (rls.staff_exam_access(exam_attempts.exam_id));

-- ---------------------------------------------------------------------------
-- exam_attempts: parent read (preserved from original 0018 policy)
-- Parents see attempts for their children when results are published.
-- The original 0018 exam_attempts_staff_read included this parent component;
-- v1 of 0029 dropped it. This separate policy restores it.
-- ---------------------------------------------------------------------------

CREATE POLICY exam_attempts_parent_read
  ON public.exam_attempts
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.pupils p
      WHERE p.parent_id = auth.uid()
        AND p.id = exam_attempts.pupil_id
    )
    AND EXISTS (
      SELECT 1 FROM public.exam_results er
      WHERE er.attempt_id = exam_attempts.id
        AND er.published = true
    )
  );

-- ---------------------------------------------------------------------------
-- exam_answers: staff read via attempt → exam campus
-- ---------------------------------------------------------------------------

CREATE POLICY exam_answers_staff_read
  ON public.exam_answers
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.exam_attempts a
      WHERE a.id = exam_answers.attempt_id
        AND rls.staff_exam_access(a.exam_id)
    )
  );

-- ---------------------------------------------------------------------------
-- exam_results: staff read + insert + update via parent exam campus
-- Combined read: students (own published) + parents (children published)
--               + staff (campus-scoped)
-- ---------------------------------------------------------------------------

CREATE POLICY exam_results_read
  ON public.exam_results
  FOR SELECT TO authenticated
  USING (
    -- Students: own published results
    (pupil_id = rls.student_pupil_id() AND published = true)
    OR
    -- Parents: children's published results
    (
      published = true
      AND EXISTS (
        SELECT 1 FROM public.pupils p
        WHERE p.parent_id = auth.uid()
          AND p.id = exam_results.pupil_id
      )
    )
    OR
    -- Staff: campus-scoped via parent exam
    rls.staff_exam_access(exam_results.exam_id)
  );

CREATE POLICY exam_results_staff_insert
  ON public.exam_results
  FOR INSERT TO authenticated
  WITH CHECK (rls.staff_exam_access(exam_results.exam_id));

CREATE POLICY exam_results_staff_update
  ON public.exam_results
  FOR UPDATE TO authenticated
  USING (rls.staff_exam_access(exam_results.exam_id))
  WITH CHECK (rls.staff_exam_access(exam_results.exam_id));

-- ---------------------------------------------------------------------------
-- exam_events: staff read via parent exam campus + students read own
-- ---------------------------------------------------------------------------

CREATE POLICY exam_events_read
  ON public.exam_events
  FOR SELECT TO authenticated
  USING (
    rls.staff_exam_access(exam_events.exam_id)
    OR pupil_id = rls.student_pupil_id()
  );

-- ============================================================================
-- TRIGGER: validate exam campus matches class campus
-- Fires BEFORE INSERT and UPDATE on exams.
-- If class_id is set:
--   - If campus_id is NULL, auto-derive from the class's campus_id.
--   - If campus_id is set, verify it matches the class's campus_id; reject if mismatched.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.validate_exam_campus_class()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO pg_catalog, public
AS $$
DECLARE
  v_class_campus_id uuid;
BEGIN
  IF NEW.class_id IS NOT NULL THEN
    SELECT campus_id INTO v_class_campus_id
    FROM public.classes
    WHERE id = NEW.class_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Referenced class does not exist.';
    END IF;

    IF NEW.campus_id IS NULL THEN
      -- Auto-derive campus from class
      NEW.campus_id := v_class_campus_id;
    ELSIF v_class_campus_id IS NOT NULL AND NEW.campus_id != v_class_campus_id THEN
      RAISE EXCEPTION 'Exam campus (%) does not match class campus (%).', NEW.campus_id, v_class_campus_id;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_exam_campus_class ON public.exams;
CREATE TRIGGER trg_validate_exam_campus_class
  BEFORE INSERT OR UPDATE OF class_id, campus_id ON public.exams
  FOR EACH ROW EXECUTE FUNCTION public.validate_exam_campus_class();

-- ============================================================================
-- INDEX for campus-scoped exam queries
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_exams_campus_id_active
  ON public.exams(campus_id)
  WHERE campus_id IS NOT NULL;
