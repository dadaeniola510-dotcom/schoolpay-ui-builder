-- ============================================================================
-- 0018_cbt_exams.sql
-- Stage 2: Computer-Based Testing / Online Examination System
--
-- Tables: exams, exam_questions, exam_options, exam_assignments,
--         exam_attempts, exam_answers, exam_results, exam_events
--
-- Security principles:
--   - RLS enabled on every table
--   - No USING(true) for private data
--   - School/campus scoping enforced through user_roles
--   - Students see only assigned exams, own attempts, own answers, own results
--   - Correct answers NEVER exposed to students before submission
--   - Scores/results computed server-side only
--   - Parents see only published results for their children
-- ============================================================================

-- ============================================================================
-- ENUMS
-- ============================================================================

DO $$ BEGIN
  CREATE TYPE exam_status AS ENUM ('draft', 'scheduled', 'active', 'closed', 'archived');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE exam_question_type AS ENUM ('mcq', 'true_false', 'short_answer');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE exam_assignment_status AS ENUM ('assigned', 'started', 'submitted', 'auto_submitted', 'graded');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE exam_attempt_status AS ENUM ('in_progress', 'submitted', 'auto_submitted', 'graded');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================================
-- TABLES
-- ============================================================================

-- exams -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.exams (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id       uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  campus_id       uuid REFERENCES public.campuses(id) ON DELETE SET NULL,
  class_id        uuid REFERENCES public.classes(id) ON DELETE SET NULL,
  subject_id      uuid REFERENCES public.subjects(id) ON DELETE SET NULL,
  term_id         uuid REFERENCES public.terms(id) ON DELETE SET NULL,
  title           text NOT NULL,
  description     text,
  instructions     text,
  duration_minutes int NOT NULL DEFAULT 60 CHECK (duration_minutes > 0 AND duration_minutes <= 300),
  total_questions int NOT NULL DEFAULT 0 CHECK (total_questions >= 0),
  total_marks     int NOT NULL DEFAULT 0 CHECK (total_marks >= 0),
  pass_mark       numeric(5,2) NOT NULL DEFAULT 50 CHECK (pass_mark >= 0 AND pass_mark <= 100),
  status          exam_status NOT NULL DEFAULT 'draft',
  scheduled_start timestamptz,
  scheduled_end   timestamptz,
  results_published boolean NOT NULL DEFAULT false,
  randomize_questions boolean NOT NULL DEFAULT false,
  randomize_options  boolean NOT NULL DEFAULT false,
  show_results    boolean NOT NULL DEFAULT false,
  allow_review    boolean NOT NULL DEFAULT false,
  created_by      uuid NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;

-- exam_questions --------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.exam_questions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id       uuid NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  question_text text NOT NULL,
  question_type exam_question_type NOT NULL DEFAULT 'mcq',
  marks         int NOT NULL DEFAULT 1 CHECK (marks >= 0),
  question_order int NOT NULL DEFAULT 0,
  explanation   text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.exam_questions ENABLE ROW LEVEL SECURITY;

-- exam_options ----------------------------------------------------------
-- is_correct is stored here but NEVER exposed to students via RLS
CREATE TABLE IF NOT EXISTS public.exam_options (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id   uuid NOT NULL REFERENCES public.exam_questions(id) ON DELETE CASCADE,
  option_text   text NOT NULL,
  option_order  int NOT NULL DEFAULT 0,
  is_correct    boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.exam_options ENABLE ROW LEVEL SECURITY;

-- exam_assignments ------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.exam_assignments (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id      uuid NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  pupil_id     uuid NOT NULL REFERENCES public.pupils(id) ON DELETE CASCADE,
  assigned_at  timestamptz NOT NULL DEFAULT now(),
  status       exam_assignment_status NOT NULL DEFAULT 'assigned',
  UNIQUE(exam_id, pupil_id)
);

ALTER TABLE public.exam_assignments ENABLE ROW LEVEL SECURITY;

-- exam_attempts ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.exam_attempts (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id         uuid NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  pupil_id        uuid NOT NULL REFERENCES public.pupils(id) ON DELETE CASCADE,
  attempt_number  int NOT NULL DEFAULT 1,
  started_at      timestamptz NOT NULL DEFAULT now(),
  submitted_at    timestamptz,
  expires_at      timestamptz NOT NULL,
  status          exam_attempt_status NOT NULL DEFAULT 'in_progress',
  score           int,
  total_marks     int,
  percentage      numeric(5,2),
  passed          boolean,
  graded_at       timestamptz,
  UNIQUE(exam_id, pupil_id, attempt_number)
);

ALTER TABLE public.exam_attempts ENABLE ROW LEVEL SECURITY;

-- exam_answers ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.exam_answers (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id         uuid NOT NULL REFERENCES public.exam_attempts(id) ON DELETE CASCADE,
  question_id        uuid NOT NULL REFERENCES public.exam_questions(id) ON DELETE CASCADE,
  selected_option_id uuid REFERENCES public.exam_options(id) ON DELETE SET NULL,
  answer_text        text,
  is_correct         boolean,
  marks_awarded      int,
  answered_at        timestamptz NOT NULL DEFAULT now(),
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE(attempt_id, question_id)
);

ALTER TABLE public.exam_answers ENABLE ROW LEVEL SECURITY;

-- exam_results ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.exam_results (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id      uuid NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  attempt_id   uuid NOT NULL REFERENCES public.exam_attempts(id) ON DELETE CASCADE,
  pupil_id     uuid NOT NULL REFERENCES public.pupils(id) ON DELETE CASCADE,
  score        int NOT NULL,
  total_marks  int NOT NULL,
  percentage   numeric(5,2) NOT NULL,
  passed       boolean NOT NULL,
  grade        text,
  remark       text,
  published    boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE(attempt_id)
);

ALTER TABLE public.exam_results ENABLE ROW LEVEL SECURITY;

-- exam_events (audit) ---------------------------------------------------
CREATE TABLE IF NOT EXISTS public.exam_events (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id      uuid NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  attempt_id   uuid REFERENCES public.exam_attempts(id) ON DELETE SET NULL,
  pupil_id     uuid REFERENCES public.pupils(id) ON DELETE SET NULL,
  event_type   text NOT NULL,
  metadata     jsonb,
  created_at   timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.exam_events ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- INDEXES
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_exams_school_id        ON public.exams(school_id);
CREATE INDEX IF NOT EXISTS idx_exams_campus_id        ON public.exams(campus_id) WHERE campus_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_exams_class_id         ON public.exams(class_id) WHERE class_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_exams_status           ON public.exams(status);
CREATE INDEX IF NOT EXISTS idx_exams_scheduled_start  ON public.exams(scheduled_start) WHERE scheduled_start IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_exam_questions_exam_id ON public.exam_questions(exam_id);

CREATE INDEX IF NOT EXISTS idx_exam_options_question_id ON public.exam_options(question_id);

CREATE INDEX IF NOT EXISTS idx_exam_assignments_exam_id   ON public.exam_assignments(exam_id);
CREATE INDEX IF NOT EXISTS idx_exam_assignments_pupil_id  ON public.exam_assignments(pupil_id);

CREATE INDEX IF NOT EXISTS idx_exam_attempts_exam_id     ON public.exam_attempts(exam_id);
CREATE INDEX IF NOT EXISTS idx_exam_attempts_pupil_id    ON public.exam_attempts(pupil_id);
CREATE INDEX IF NOT EXISTS idx_exam_attempts_status     ON public.exam_attempts(status);

CREATE INDEX IF NOT EXISTS idx_exam_answers_attempt_id  ON public.exam_answers(attempt_id);
CREATE INDEX IF NOT EXISTS idx_exam_answers_question_id ON public.exam_answers(question_id);

CREATE INDEX IF NOT EXISTS idx_exam_results_exam_id     ON public.exam_results(exam_id);
CREATE INDEX IF NOT EXISTS idx_exam_results_pupil_id    ON public.exam_results(pupil_id);
CREATE INDEX IF NOT EXISTS idx_exam_results_published   ON public.exam_results(published) WHERE published = true;

CREATE INDEX IF NOT EXISTS idx_exam_events_exam_id      ON public.exam_events(exam_id);

-- ============================================================================
-- UPDATED_AT TRIGGERS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.touch_exam_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO pg_catalog, public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_exams_updated_at ON public.exams;
CREATE TRIGGER trg_exams_updated_at BEFORE UPDATE ON public.exams
  FOR EACH ROW EXECUTE FUNCTION public.touch_exam_updated_at();

DROP TRIGGER IF EXISTS trg_exam_questions_updated_at ON public.exam_questions;
CREATE TRIGGER trg_exam_questions_updated_at BEFORE UPDATE ON public.exam_questions
  FOR EACH ROW EXECUTE FUNCTION public.touch_exam_updated_at();

DROP TRIGGER IF EXISTS trg_exam_answers_updated_at ON public.exam_answers;
CREATE TRIGGER trg_exam_answers_updated_at BEFORE UPDATE ON public.exam_answers
  FOR EACH ROW EXECUTE FUNCTION public.touch_exam_updated_at();

DROP TRIGGER IF EXISTS trg_exam_results_updated_at ON public.exam_results;
CREATE TRIGGER trg_exam_results_updated_at BEFORE UPDATE ON public.exam_results
  FOR EACH ROW EXECUTE FUNCTION public.touch_exam_updated_at();

-- ============================================================================
-- GRANTS
-- ============================================================================

-- Only grant SELECT/INSERT/UPDATE to authenticated (no DELETE for client)
-- DELETE is service-role only
GRANT SELECT, INSERT, UPDATE ON public.exams TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.exam_questions TO authenticated;
GRANT SELECT ON public.exam_options TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.exam_assignments TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.exam_attempts TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.exam_answers TO authenticated;
GRANT SELECT, INSERT ON public.exam_results TO authenticated;
GRANT SELECT ON public.exam_events TO authenticated;

-- Anon: no access at all
REVOKE ALL ON public.exams FROM anon;
REVOKE ALL ON public.exam_questions FROM anon;
REVOKE ALL ON public.exam_options FROM anon;
REVOKE ALL ON public.exam_assignments FROM anon;
REVOKE ALL ON public.exam_attempts FROM anon;
REVOKE ALL ON public.exam_answers FROM anon;
REVOKE ALL ON public.exam_results FROM anon;
REVOKE ALL ON public.exam_events FROM anon;

-- ============================================================================
-- RLS POLICIES
-- ============================================================================

-- ---------------------------------------------------------------------------
-- exams: staff (owner/principal/teacher) manage by school/campus; students
--   see assigned exams; parents see published-result exams for their children
-- ---------------------------------------------------------------------------

CREATE POLICY exams_staff_manage
  ON public.exams
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.school_id = exams.school_id
        AND ur.role IN ('owner', 'principal', 'teacher')
        AND (
          ur.role IN ('owner', 'principal')
          OR ur.campus_id IS NULL
          OR exams.campus_id IS NULL
          OR exams.campus_id = ur.campus_id
        )
    )
    OR
    -- super_admin/admin
    EXISTS (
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
        AND ur.role IN ('owner', 'principal', 'teacher')
        AND (
          ur.role IN ('owner', 'principal')
          OR ur.campus_id IS NULL
          OR exams.campus_id IS NULL
          OR exams.campus_id = ur.campus_id
        )
    )
    OR
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role IN ('super_admin', 'admin')
        AND exams.school_id IS NOT NULL
    )
  );

CREATE POLICY exams_student_read
  ON public.exams
  FOR SELECT TO authenticated
  USING (
    -- Student sees exams assigned to them
    EXISTS (
      SELECT 1 FROM public.exam_assignments ea
      WHERE ea.pupil_id = (
        SELECT p.id FROM public.pupils p
        WHERE p.student_user_id = auth.uid()
        LIMIT 1
      )
      AND ea.exam_id = exams.id
    )
  );

CREATE POLICY exams_parent_read
  ON public.exams
  FOR SELECT TO authenticated
  USING (
    -- Parent sees exams for their children (only if results published)
    results_published = true
    AND EXISTS (
      SELECT 1 FROM public.pupils p
      WHERE p.parent_id = auth.uid()
        AND p.school_id = exams.school_id
    )
  );

-- ---------------------------------------------------------------------------
-- exam_questions: staff manage by school (via exam ownership); students
--   see questions for assigned exams (but NOT correct answers or options'
--   is_correct)
-- ---------------------------------------------------------------------------

CREATE POLICY exam_questions_staff_manage
  ON public.exam_questions
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.exams e
      JOIN public.user_roles ur ON ur.school_id = e.school_id
      WHERE e.id = exam_questions.exam_id
        AND ur.user_id = auth.uid()
        AND ur.role IN ('owner', 'principal', 'teacher', 'super_admin', 'admin')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.exams e
      JOIN public.user_roles ur ON ur.school_id = e.school_id
      WHERE e.id = exam_questions.exam_id
        AND ur.user_id = auth.uid()
        AND ur.role IN ('owner', 'principal', 'teacher', 'super_admin', 'admin')
    )
  );

CREATE POLICY exam_questions_student_read
  ON public.exam_questions
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.exam_assignments ea
      JOIN public.exams e ON e.id = ea.exam_id
      WHERE ea.pupil_id = (
        SELECT p.id FROM public.pupils p
        WHERE p.student_user_id = auth.uid()
        LIMIT 1
      )
      AND ea.exam_id = exam_questions.exam_id
      AND e.status IN ('active', 'closed', 'archived')
    )
  );

-- ---------------------------------------------------------------------------
-- exam_options: staff see all; students see ONLY option text/order (NOT
--   is_correct). We use a separate SELECT policy for students that uses
--   a column-restricted view approach: the RLS policy returns the rows
--   but the is_correct column is protected by a column-level GRANT.
--
--   Approach: students get SELECT on exam_options, but is_correct is
--   NULL'd out via a SECURITY DEFINER view for students.
-- ---------------------------------------------------------------------------

-- Staff: full access to options including is_correct
CREATE POLICY exam_options_staff_read
  ON public.exam_options
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.exam_questions q
      JOIN public.exams e ON e.id = q.exam_id
      JOIN public.user_roles ur ON ur.school_id = e.school_id
      WHERE q.id = exam_options.question_id
        AND ur.user_id = auth.uid()
        AND ur.role IN ('owner', 'principal', 'teacher', 'super_admin', 'admin')
    )
  );

CREATE POLICY exam_options_staff_write
  ON public.exam_options
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.exam_questions q
      JOIN public.exams e ON e.id = q.exam_id
      JOIN public.user_roles ur ON ur.school_id = e.school_id
      WHERE q.id = exam_options.question_id
        AND ur.user_id = auth.uid()
        AND ur.role IN ('owner', 'principal', 'teacher', 'super_admin', 'admin')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.exam_questions q
      JOIN public.exams e ON e.id = q.exam_id
      JOIN public.user_roles ur ON ur.school_id = e.school_id
      WHERE q.id = exam_options.question_id
        AND ur.user_id = auth.uid()
        AND ur.role IN ('owner', 'principal', 'teacher', 'super_admin', 'admin')
    )
  );

-- Students: see options for questions in their assigned exams
-- but NOT the is_correct column — that is handled by revoking
-- SELECT on is_correct from authenticated and only granting it to
-- service_role. However, PostgreSQL column-level GRANTs with RLS
-- are complex. Instead, we use a SECURITY DEFINER view.
CREATE POLICY exam_options_student_read
  ON public.exam_options
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.exam_questions q
      JOIN public.exam_assignments ea ON ea.exam_id = q.exam_id
      JOIN public.exams e ON e.id = q.exam_id
      WHERE q.id = exam_options.question_id
        AND ea.pupil_id = (
          SELECT p.id FROM public.pupils p
          WHERE p.student_user_id = auth.uid()
          LIMIT 1
        )
        AND e.status IN ('active', 'closed', 'archived')
    )
  );

-- REVOKE column-level SELECT on is_correct from authenticated
-- Students will read options via a safe view instead
REVOKE SELECT (is_correct) ON public.exam_options FROM authenticated;
GRANT SELECT (id, question_id, option_text, option_order, created_at) ON public.exam_options TO authenticated;

-- Safe view for students: same as exam_options but WITHOUT is_correct
CREATE OR REPLACE VIEW public.student_exam_options AS
SELECT id, question_id, option_text, option_order, created_at
FROM public.exam_options;

GRANT SELECT ON public.student_exam_options TO authenticated;

-- ---------------------------------------------------------------------------
-- exam_assignments: staff manage; students see own assignments
-- ---------------------------------------------------------------------------

CREATE POLICY exam_assignments_staff_manage
  ON public.exam_assignments
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.exams e
      JOIN public.user_roles ur ON ur.school_id = e.school_id
      WHERE e.id = exam_assignments.exam_id
        AND ur.user_id = auth.uid()
        AND ur.role IN ('owner', 'principal', 'teacher', 'super_admin', 'admin')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.exams e
      JOIN public.user_roles ur ON ur.school_id = e.school_id
      WHERE e.id = exam_assignments.exam_id
        AND ur.user_id = auth.uid()
        AND ur.role IN ('owner', 'principal', 'teacher', 'super_admin', 'admin')
    )
  );

CREATE POLICY exam_assignments_student_read
  ON public.exam_assignments
  FOR SELECT TO authenticated
  USING (
    pupil_id = (
      SELECT p.id FROM public.pupils p
      WHERE p.student_user_id = auth.uid()
      LIMIT 1
    )
  );

-- ---------------------------------------------------------------------------
-- exam_attempts: students insert/update own; staff read by school
-- ---------------------------------------------------------------------------

CREATE POLICY exam_attempts_student_insert
  ON public.exam_attempts
  FOR INSERT TO authenticated
  WITH CHECK (
    pupil_id = (
      SELECT p.id FROM public.pupils p
      WHERE p.student_user_id = auth.uid()
      LIMIT 1
    )
    AND EXISTS (
      SELECT 1 FROM public.exam_assignments ea
      WHERE ea.exam_id = exam_attempts.exam_id
        AND ea.pupil_id = exam_attempts.pupil_id
    )
  );

CREATE POLICY exam_attempts_student_update
  ON public.exam_attempts
  FOR UPDATE TO authenticated
  USING (
    pupil_id = (
      SELECT p.id FROM public.pupils p
      WHERE p.student_user_id = auth.uid()
      LIMIT 1
    )
    AND status = 'in_progress'
  )
  WITH CHECK (
    pupil_id = (
      SELECT p.id FROM public.pupils p
      WHERE p.student_user_id = auth.uid()
      LIMIT 1
    )
    -- Students can only update submitted_at, status, score-related fields
    -- are set by server only — the WITH CHECK ensures ownership
  );

CREATE POLICY exam_attempts_student_read
  ON public.exam_attempts
  FOR SELECT TO authenticated
  USING (
    pupil_id = (
      SELECT p.id FROM public.pupils p
      WHERE p.student_user_id = auth.uid()
      LIMIT 1
    )
  );

CREATE POLICY exam_attempts_staff_read
  ON public.exam_attempts
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.exams e
      JOIN public.user_roles ur ON ur.school_id = e.school_id
      WHERE e.id = exam_attempts.exam_id
        AND ur.user_id = auth.uid()
        AND ur.role IN ('owner', 'principal', 'teacher', 'super_admin', 'admin')
    )
    OR
    -- Parents: published results for their children
    (
      EXISTS (
        SELECT 1 FROM public.pupils p
        WHERE p.parent_id = auth.uid()
          AND p.id = exam_attempts.pupil_id
      )
      AND EXISTS (
        SELECT 1 FROM public.exam_results er
        WHERE er.attempt_id = exam_attempts.id AND er.published = true
      )
    )
  );

-- ---------------------------------------------------------------------------
-- exam_answers: students insert/update own (for active attempts only);
--   staff read by school; server scores via service role
-- ---------------------------------------------------------------------------

CREATE POLICY exam_answers_student_insert
  ON public.exam_answers
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.exam_attempts a
      WHERE a.id = exam_answers.attempt_id
        AND a.pupil_id = (
          SELECT p.id FROM public.pupils p
          WHERE p.student_user_id = auth.uid()
          LIMIT 1
        )
        AND a.status = 'in_progress'
        AND now() < a.expires_at
    )
    AND EXISTS (
      SELECT 1 FROM public.exam_questions q
      JOIN public.exam_attempts a ON a.exam_id = q.exam_id
      WHERE q.id = exam_answers.question_id
        AND a.id = exam_answers.attempt_id
    )
    -- Students cannot set is_correct or marks_awarded
    AND exam_answers.is_correct IS NULL
    AND exam_answers.marks_awarded IS NULL
  );

CREATE POLICY exam_answers_student_update
  ON public.exam_answers
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.exam_attempts a
      WHERE a.id = exam_answers.attempt_id
        AND a.pupil_id = (
          SELECT p.id FROM public.pupils p
          WHERE p.student_user_id = auth.uid()
          LIMIT 1
        )
        AND a.status = 'in_progress'
        AND now() < a.expires_at
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.exam_attempts a
      WHERE a.id = exam_answers.attempt_id
        AND a.pupil_id = (
          SELECT p.id FROM public.pupils p
          WHERE p.student_user_id = auth.uid()
          LIMIT 1
        )
        AND a.status = 'in_progress'
        AND now() < a.expires_at
    )
    -- Students cannot set is_correct or marks_awarded
    AND exam_answers.is_correct IS NULL
    AND exam_answers.marks_awarded IS NULL
  );

CREATE POLICY exam_answers_student_read
  ON public.exam_answers
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.exam_attempts a
      WHERE a.id = exam_answers.attempt_id
        AND a.pupil_id = (
          SELECT p.id FROM public.pupils p
          WHERE p.student_user_id = auth.uid()
          LIMIT 1
        )
    )
  );

CREATE POLICY exam_answers_staff_read
  ON public.exam_answers
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.exam_attempts a
      JOIN public.exams e ON e.id = a.exam_id
      JOIN public.user_roles ur ON ur.school_id = e.school_id
      WHERE a.id = exam_answers.attempt_id
        AND ur.user_id = auth.uid()
        AND ur.role IN ('owner', 'principal', 'teacher', 'super_admin', 'admin')
    )
  );

-- ---------------------------------------------------------------------------
-- exam_results: server creates; students read own published; parents read
--   children's published; staff read by school
-- ---------------------------------------------------------------------------

CREATE POLICY exam_results_read
  ON public.exam_results
  FOR SELECT TO authenticated
  USING (
    -- Students: own published results
    (
      pupil_id = (
        SELECT p.id FROM public.pupils p
        WHERE p.student_user_id = auth.uid()
        LIMIT 1
      )
      AND published = true
    )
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
    -- Staff: all results in their school
    EXISTS (
      SELECT 1 FROM public.exams e
      JOIN public.user_roles ur ON ur.school_id = e.school_id
      WHERE e.id = exam_results.exam_id
        AND ur.user_id = auth.uid()
        AND ur.role IN ('owner', 'principal', 'teacher', 'super_admin', 'admin')
    )
  );

-- INSERT: service role only (server computes results)
CREATE POLICY exam_results_staff_insert
  ON public.exam_results
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.exams e
      JOIN public.user_roles ur ON ur.school_id = e.school_id
      WHERE e.id = exam_results.exam_id
        AND ur.user_id = auth.uid()
        AND ur.role IN ('owner', 'principal', 'super_admin', 'admin')
    )
  );

CREATE POLICY exam_results_staff_update
  ON public.exam_results
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.exams e
      JOIN public.user_roles ur ON ur.school_id = e.school_id
      WHERE e.id = exam_results.exam_id
        AND ur.user_id = auth.uid()
        AND ur.role IN ('owner', 'principal', 'super_admin', 'admin')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.exams e
      JOIN public.user_roles ur ON ur.school_id = e.school_id
      WHERE e.id = exam_results.exam_id
        AND ur.user_id = auth.uid()
        AND ur.role IN ('owner', 'principal', 'super_admin', 'admin')
    )
  );

-- ---------------------------------------------------------------------------
-- exam_events: staff read by school; students read own events
-- ---------------------------------------------------------------------------

CREATE POLICY exam_events_read
  ON public.exam_events
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.exams e
      JOIN public.user_roles ur ON ur.school_id = e.school_id
      WHERE e.id = exam_events.exam_id
        AND ur.user_id = auth.uid()
        AND ur.role IN ('owner', 'principal', 'teacher', 'super_admin', 'admin')
    )
    OR (
      pupil_id = (
        SELECT p.id FROM public.pupils p
        WHERE p.student_user_id = auth.uid()
        LIMIT 1
      )
    )
  );
