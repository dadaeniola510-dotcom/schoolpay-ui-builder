-- Pupils register with their own email (usually Gmail). A forgotten password is
-- reset only after the class teacher approves the pupil's request; the reset
-- link then goes to the pupil's own mailbox. Teachers never see or set passwords.
ALTER TABLE public.pupils ADD COLUMN IF NOT EXISTS student_email text;

CREATE TABLE IF NOT EXISTS public.password_reset_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  pupil_id uuid NOT NULL REFERENCES public.pupils(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','declined')),
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_by uuid,
  decided_at timestamptz
);
CREATE INDEX IF NOT EXISTS password_reset_requests_pupil_idx ON public.password_reset_requests (pupil_id, status);
-- Service role only: no policies, so no browser access.
ALTER TABLE public.password_reset_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.password_reset_requests FROM anon, authenticated;
