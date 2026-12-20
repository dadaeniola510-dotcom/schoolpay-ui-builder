-- Exam approval: teachers submit, the principal reviews and approves.
ALTER TABLE public.exams
  ADD COLUMN IF NOT EXISTS submitted_at timestamptz,
  ADD COLUMN IF NOT EXISTS approved_by uuid,
  ADD COLUMN IF NOT EXISTS approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS approval_note text;
-- Exams that already went live before this rule count as approved.
UPDATE public.exams SET approved_at = coalesce(approved_at, now())
  WHERE status IN ('scheduled','active','closed') AND approved_at IS NULL;
