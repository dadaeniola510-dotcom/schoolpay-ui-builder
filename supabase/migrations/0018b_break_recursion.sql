-- 0018b_break_recursion.sql
-- SECURITY DEFINER helpers to break RLS recursion in student exam policies.
-- Same pattern as existing rls.is_school_admin().

-- student_has_exam_assignment: checks if the current student is assigned to an exam
CREATE OR REPLACE FUNCTION rls.student_has_exam_assignment(check_exam_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.exam_assignments ea
    WHERE ea.pupil_id = rls.student_pupil_id()
      AND ea.exam_id = check_exam_id
  );
$$;

-- student_exam_is_active: checks if student is assigned AND exam status allows access
CREATE OR REPLACE FUNCTION rls.student_exam_is_active(check_exam_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.exam_assignments ea
    JOIN public.exams e ON e.id = ea.exam_id
    WHERE ea.pupil_id = rls.student_pupil_id()
      AND ea.exam_id = check_exam_id
      AND e.status IN ('active', 'closed', 'archived')
  );
$$;

-- student_owns_active_attempt: checks if attempt belongs to student and is in_progress + not expired
CREATE OR REPLACE FUNCTION rls.student_owns_active_attempt(check_attempt_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.exam_attempts a
    WHERE a.id = check_attempt_id
      AND a.pupil_id = rls.student_pupil_id()
      AND a.status = 'in_progress'
      AND now() < a.expires_at
  );
$$;

-- student_owns_attempt: checks if attempt belongs to student (any status)
CREATE OR REPLACE FUNCTION rls.student_owns_attempt(check_attempt_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.exam_attempts a
    WHERE a.id = check_attempt_id
      AND a.pupil_id = rls.student_pupil_id()
  );
$$;

-- question_belongs_to_attempt: checks if a question belongs to the same exam as an attempt
CREATE OR REPLACE FUNCTION rls.question_belongs_to_attempt(check_question_id uuid, check_attempt_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.exam_questions q
    JOIN public.exam_attempts a ON a.exam_id = q.exam_id
    WHERE q.id = check_question_id
      AND a.id = check_attempt_id
  );
$$;

GRANT EXECUTE ON FUNCTION rls.student_has_exam_assignment(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION rls.student_exam_is_active(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION rls.student_owns_active_attempt(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION rls.student_owns_attempt(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION rls.question_belongs_to_attempt(uuid, uuid) TO authenticated;

-- Now drop and recreate all student policies using these helpers
DROP POLICY IF EXISTS exams_student_read ON public.exams;
DROP POLICY IF EXISTS exam_questions_student_read ON public.exam_questions;
DROP POLICY IF EXISTS exam_options_student_read ON public.exam_options;
DROP POLICY IF EXISTS exam_assignments_student_read ON public.exam_assignments;
DROP POLICY IF EXISTS exam_attempts_student_insert ON public.exam_attempts;
DROP POLICY IF EXISTS exam_attempts_student_update ON public.exam_attempts;
DROP POLICY IF EXISTS exam_attempts_student_read ON public.exam_attempts;
DROP POLICY IF EXISTS exam_answers_student_insert ON public.exam_answers;
DROP POLICY IF EXISTS exam_answers_student_update ON public.exam_answers;
DROP POLICY IF EXISTS exam_answers_student_read ON public.exam_answers;
DROP POLICY IF EXISTS exam_results_read ON public.exam_results;
DROP POLICY IF EXISTS exam_events_read ON public.exam_events;

-- exams: student sees assigned exams
CREATE POLICY exams_student_read
  ON public.exams FOR SELECT TO authenticated
  USING (rls.student_has_exam_assignment(exams.id));

-- exam_questions: student sees questions for active assigned exams
CREATE POLICY exam_questions_student_read
  ON public.exam_questions FOR SELECT TO authenticated
  USING (rls.student_exam_is_active(exam_questions.exam_id));

-- exam_options: student sees options for questions in active assigned exams
CREATE POLICY exam_options_student_read
  ON public.exam_options FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.exam_questions q
      WHERE q.id = exam_options.question_id
        AND rls.student_exam_is_active(q.exam_id)
    )
  );

-- exam_assignments: student sees own assignments
CREATE POLICY exam_assignments_student_read
  ON public.exam_assignments FOR SELECT TO authenticated
  USING (pupil_id = rls.student_pupil_id());

-- exam_attempts: student can insert own (with assignment check)
CREATE POLICY exam_attempts_student_insert
  ON public.exam_attempts FOR INSERT TO authenticated
  WITH CHECK (
    pupil_id = rls.student_pupil_id()
    AND rls.student_has_exam_assignment(exam_attempts.exam_id)
  );

-- exam_attempts: student can update own in_progress
CREATE POLICY exam_attempts_student_update
  ON public.exam_attempts FOR UPDATE TO authenticated
  USING (pupil_id = rls.student_pupil_id() AND status = 'in_progress')
  WITH CHECK (pupil_id = rls.student_pupil_id());

-- exam_attempts: student reads own
CREATE POLICY exam_attempts_student_read
  ON public.exam_attempts FOR SELECT TO authenticated
  USING (pupil_id = rls.student_pupil_id());

-- exam_answers: student insert (active attempt, question belongs to exam, no score)
CREATE POLICY exam_answers_student_insert
  ON public.exam_answers FOR INSERT TO authenticated
  WITH CHECK (
    rls.student_owns_active_attempt(exam_answers.attempt_id)
    AND rls.question_belongs_to_attempt(exam_answers.question_id, exam_answers.attempt_id)
    AND exam_answers.is_correct IS NULL
    AND exam_answers.marks_awarded IS NULL
  );

-- exam_answers: student update (active attempt, no score tampering)
CREATE POLICY exam_answers_student_update
  ON public.exam_answers FOR UPDATE TO authenticated
  USING (rls.student_owns_active_attempt(exam_answers.attempt_id))
  WITH CHECK (
    rls.student_owns_active_attempt(exam_answers.attempt_id)
    AND exam_answers.is_correct IS NULL
    AND exam_answers.marks_awarded IS NULL
  );

-- exam_answers: student reads own
CREATE POLICY exam_answers_student_read
  ON public.exam_answers FOR SELECT TO authenticated
  USING (rls.student_owns_attempt(exam_answers.attempt_id));

-- exam_results: students see own published; parents see children published; staff see school
CREATE POLICY exam_results_read
  ON public.exam_results FOR SELECT TO authenticated
  USING (
    (pupil_id = rls.student_pupil_id() AND published = true)
    OR
    (published = true AND EXISTS (
      SELECT 1 FROM public.pupils p
      WHERE p.parent_id = auth.uid() AND p.id = exam_results.pupil_id
    ))
    OR
    EXISTS (
      SELECT 1 FROM public.exams e
      JOIN public.user_roles ur ON ur.school_id = e.school_id
      WHERE e.id = exam_results.exam_id
        AND ur.user_id = auth.uid()
        AND ur.role IN ('owner', 'principal', 'teacher', 'super_admin', 'admin')
    )
  );

-- exam_events: staff see school events; students see own
CREATE POLICY exam_events_read
  ON public.exam_events FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.exams e
      JOIN public.user_roles ur ON ur.school_id = e.school_id
      WHERE e.id = exam_events.exam_id
        AND ur.user_id = auth.uid()
        AND ur.role IN ('owner', 'principal', 'teacher', 'super_admin', 'admin')
    )
    OR pupil_id = rls.student_pupil_id()
  );
