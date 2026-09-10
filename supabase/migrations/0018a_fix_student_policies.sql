-- Fix student policies to use rls.student_pupil_id() and avoid recursion
-- Run after creating rls.student_pupil_id()

-- Drop old student policies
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
DROP POLICY IF EXISTS exams_student_read ON public.exams;

-- exams_student_read
CREATE POLICY exams_student_read
  ON public.exams FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.exam_assignments ea
      WHERE ea.pupil_id = rls.student_pupil_id()
        AND ea.exam_id = exams.id
    )
  );

-- exam_questions_student_read
CREATE POLICY exam_questions_student_read
  ON public.exam_questions FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.exam_assignments ea
      JOIN public.exams e ON e.id = ea.exam_id
      WHERE ea.pupil_id = rls.student_pupil_id()
        AND ea.exam_id = exam_questions.exam_id
        AND e.status = 'active' OR e.status = 'closed' OR e.status = 'archived'
    )
  );

-- exam_options_student_read
CREATE POLICY exam_options_student_read
  ON public.exam_options FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.exam_questions q
      JOIN public.exam_assignments ea ON ea.exam_id = q.exam_id
      JOIN public.exams e ON e.id = q.exam_id
      WHERE q.id = exam_options.question_id
        AND ea.pupil_id = rls.student_pupil_id()
        AND (e.status = 'active' OR e.status = 'closed' OR e.status = 'archived')
    )
  );

-- exam_assignments_student_read
CREATE POLICY exam_assignments_student_read
  ON public.exam_assignments FOR SELECT TO authenticated
  USING (pupil_id = rls.student_pupil_id());

-- exam_attempts_student_insert
CREATE POLICY exam_attempts_student_insert
  ON public.exam_attempts FOR INSERT TO authenticated
  WITH CHECK (
    pupil_id = rls.student_pupil_id()
    AND EXISTS (
      SELECT 1 FROM public.exam_assignments ea
      WHERE ea.exam_id = exam_attempts.exam_id
        AND ea.pupil_id = exam_attempts.pupil_id
    )
  );

-- exam_attempts_student_update
CREATE POLICY exam_attempts_student_update
  ON public.exam_attempts FOR UPDATE TO authenticated
  USING (pupil_id = rls.student_pupil_id() AND status = 'in_progress')
  WITH CHECK (pupil_id = rls.student_pupil_id());

-- exam_attempts_student_read
CREATE POLICY exam_attempts_student_read
  ON public.exam_attempts FOR SELECT TO authenticated
  USING (pupil_id = rls.student_pupil_id());

-- exam_answers_student_insert
CREATE POLICY exam_answers_student_insert
  ON public.exam_answers FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.exam_attempts a
      WHERE a.id = exam_answers.attempt_id
        AND a.pupil_id = rls.student_pupil_id()
        AND a.status = 'in_progress'
        AND now() < a.expires_at
    )
    AND EXISTS (
      SELECT 1 FROM public.exam_questions q
      JOIN public.exam_attempts a ON a.exam_id = q.exam_id
      WHERE q.id = exam_answers.question_id
        AND a.id = exam_answers.attempt_id
    )
    AND exam_answers.is_correct IS NULL
    AND exam_answers.marks_awarded IS NULL
  );

-- exam_answers_student_update
CREATE POLICY exam_answers_student_update
  ON public.exam_answers FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.exam_attempts a
      WHERE a.id = exam_answers.attempt_id
        AND a.pupil_id = rls.student_pupil_id()
        AND a.status = 'in_progress'
        AND now() < a.expires_at
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.exam_attempts a
      WHERE a.id = exam_answers.attempt_id
        AND a.pupil_id = rls.student_pupil_id()
        AND a.status = 'in_progress'
        AND now() < a.expires_at
    )
    AND exam_answers.is_correct IS NULL
    AND exam_answers.marks_awarded IS NULL
  );

-- exam_answers_student_read
CREATE POLICY exam_answers_student_read
  ON public.exam_answers FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.exam_attempts a
      WHERE a.id = exam_answers.attempt_id
        AND a.pupil_id = rls.student_pupil_id()
    )
  );

-- exam_results_read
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

-- exam_events_read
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

-- Fix column grants on exam_options
REVOKE ALL ON public.exam_options FROM authenticated;
GRANT SELECT (id, question_id, option_text, option_order, created_at) ON public.exam_options TO authenticated;
GRANT INSERT (id, question_id, option_text, option_order, is_correct) ON public.exam_options TO authenticated;
GRANT UPDATE (option_text, option_order, is_correct) ON public.exam_options TO authenticated;
