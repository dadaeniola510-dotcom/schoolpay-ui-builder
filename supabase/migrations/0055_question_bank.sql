-- Past-question bank: one paper per exam body + subject + year (per owner), with individual questions for practice.
CREATE TABLE IF NOT EXISTS public.question_papers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid REFERENCES public.schools(id) ON DELETE CASCADE, -- NULL = platform-wide
  exam_body text NOT NULL,
  subject text NOT NULL,
  year int NOT NULL,
  title text NOT NULL,
  file_url text,
  question_count int NOT NULL DEFAULT 0,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS question_papers_unique
  ON public.question_papers (coalesce(school_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(exam_body), lower(subject), year);
CREATE INDEX IF NOT EXISTS idx_question_papers_school ON public.question_papers (school_id);

CREATE TABLE IF NOT EXISTS public.bank_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  paper_id uuid NOT NULL REFERENCES public.question_papers(id) ON DELETE CASCADE,
  position int NOT NULL DEFAULT 0,
  question_text text NOT NULL,
  options jsonb NOT NULL DEFAULT '[]',
  correct_index int NOT NULL,
  explanation text
);
CREATE INDEX IF NOT EXISTS idx_bank_questions_paper ON public.bank_questions (paper_id);

ALTER TABLE public.question_papers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bank_questions ENABLE ROW LEVEL SECURITY;
CREATE POLICY question_papers_service_only ON public.question_papers FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
CREATE POLICY bank_questions_service_only ON public.bank_questions FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
REVOKE ALL ON public.question_papers, public.bank_questions FROM anon;
