-- 0035: remember at sign-up that the owner also acts as principal.
ALTER TABLE public.school_applications
  ADD COLUMN IF NOT EXISTS owner_is_principal boolean NOT NULL DEFAULT false;
