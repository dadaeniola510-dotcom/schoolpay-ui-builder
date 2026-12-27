-- Homework submissions: files, teacher feedback, one submission per pupil per homework
ALTER TABLE public.homework_submissions
  ADD COLUMN IF NOT EXISTS file_urls text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS feedback text,
  ADD COLUMN IF NOT EXISTS graded_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS homework_submissions_one_per_pupil
  ON public.homework_submissions (homework_id, pupil_id);

-- Fee overrides: request / approve / decline workflow
ALTER TABLE public.fee_overrides
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS invoice_id uuid,
  ADD COLUMN IF NOT EXISTS previous_total_kobo bigint,
  ADD COLUMN IF NOT EXISTS requested_by uuid,
  ADD COLUMN IF NOT EXISTS decided_by uuid,
  ADD COLUMN IF NOT EXISTS decided_at timestamptz,
  ADD COLUMN IF NOT EXISTS decision_note text,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX IF NOT EXISTS idx_fee_overrides_school_status ON public.fee_overrides (school_id, status);
