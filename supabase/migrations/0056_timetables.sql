-- Class timetable + exam timetable. All access goes through server functions
-- (service role); the browser cannot read or write these tables directly.

-- One bell schedule per school: assembly, lessons, short/long breaks, closing.
CREATE TABLE IF NOT EXISTS public.timetable_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  position int NOT NULL,
  label text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('lesson','short_break','long_break','assembly','closing')),
  starts_at time NOT NULL,
  ends_at time NOT NULL,
  UNIQUE (school_id, position)
);

-- Which subjects a class studies, who teaches it, and how often.
CREATE TABLE IF NOT EXISTS public.class_subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  teacher_id uuid,
  periods_per_week int NOT NULL DEFAULT 3 CHECK (periods_per_week BETWEEN 1 AND 15),
  max_per_day int NOT NULL DEFAULT 1 CHECK (max_per_day BETWEEN 1 AND 4),
  UNIQUE (class_id, subject_id)
);
CREATE INDEX IF NOT EXISTS idx_class_subjects_school ON public.class_subjects (school_id);
CREATE INDEX IF NOT EXISTS idx_class_subjects_teacher ON public.class_subjects (teacher_id);
CREATE INDEX IF NOT EXISTS idx_class_subjects_subject ON public.class_subjects (subject_id);

-- Times a teacher cannot teach (a cell = day + lesson period).
CREATE TABLE IF NOT EXISTS public.teacher_unavailable (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL,
  day int NOT NULL CHECK (day BETWEEN 1 AND 6),
  period_id uuid NOT NULL REFERENCES public.timetable_periods(id) ON DELETE CASCADE,
  UNIQUE (teacher_id, day, period_id)
);
CREATE INDEX IF NOT EXISTS idx_teacher_unavail_school ON public.teacher_unavailable (school_id);
CREATE INDEX IF NOT EXISTS idx_teacher_unavail_period ON public.teacher_unavailable (period_id);

-- The weekly class timetable. The partial unique index makes a teacher
-- double-booking impossible even if two requests race.
CREATE TABLE IF NOT EXISTS public.timetable_slots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  day int NOT NULL CHECK (day BETWEEN 1 AND 6),
  period_id uuid NOT NULL REFERENCES public.timetable_periods(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  teacher_id uuid,
  locked boolean NOT NULL DEFAULT false,
  UNIQUE (class_id, day, period_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS timetable_teacher_once
  ON public.timetable_slots (teacher_id, day, period_id) WHERE teacher_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_timetable_slots_school ON public.timetable_slots (school_id);
CREATE INDEX IF NOT EXISTS idx_timetable_slots_period ON public.timetable_slots (period_id);
CREATE INDEX IF NOT EXISTS idx_timetable_slots_subject ON public.timetable_slots (subject_id);

-- Exam timetable: one header per exam period, many papers.
CREATE TABLE IF NOT EXISTS public.exam_timetables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  title text NOT NULL,
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  created_by uuid,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_exam_timetables_school ON public.exam_timetables (school_id);

CREATE TABLE IF NOT EXISTS public.exam_timetable_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  timetable_id uuid NOT NULL REFERENCES public.exam_timetables(id) ON DELETE CASCADE,
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  exam_date date NOT NULL,
  session text NOT NULL CHECK (session IN ('morning','afternoon')),
  starts_at time NOT NULL,
  ends_at time NOT NULL,
  UNIQUE (timetable_id, class_id, exam_date, session)
);
CREATE INDEX IF NOT EXISTS idx_exam_entries_timetable ON public.exam_timetable_entries (timetable_id);
CREATE INDEX IF NOT EXISTS idx_exam_entries_class ON public.exam_timetable_entries (class_id);
CREATE INDEX IF NOT EXISTS idx_exam_entries_subject ON public.exam_timetable_entries (subject_id);
CREATE INDEX IF NOT EXISTS idx_exam_entries_school ON public.exam_timetable_entries (school_id);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['timetable_periods','class_subjects','teacher_unavailable','timetable_slots','exam_timetables','exam_timetable_entries'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO anon, authenticated USING (false) WITH CHECK (false)', t || '_service_only', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
  END LOOP;
END $$;
