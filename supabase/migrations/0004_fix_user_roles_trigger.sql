-- ============================================================
-- Migration 0004: Fix handle_new_user trigger to set school_id
-- from user_metadata instead of leaving it NULL.
--
-- ROOT CAUSE: The original handle_new_user trigger created a
-- user_roles row with school_id=NULL even when the user was
-- invited with a specific school_id in user_metadata.
--
-- This migration replaces the trigger function to:
--   1. Insert into profiles (restoring original behavior)
--   2. Insert into user_roles with school_id from user_metadata
--
-- IMPORTANT: The ::uuid cast MUST be on the EXPRESSION RESULT,
-- not on the string literal. These are different:
--   NULLIF(NEW.raw_user_meta_data ->> 'school_id', '')::uuid  ← CORRECT
--   NULLIF(NEW.raw_user_meta_data ->> 'school_id'::uuid, '') ← WRONG (runtime error)
--
-- Run this in the Supabase SQL Editor.
-- ============================================================

-- 1. Replace the trigger function so new users get school_id
--    from their user_metadata (set during invite / registration).
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Insert profile row (same as original trigger)
  INSERT INTO public.profiles (id, full_name, email, school_id)
  VALUES (
    NEW.id,
    NEW.raw_user_meta_data ->> 'full_name',
    NEW.email,
    NULLIF(NEW.raw_user_meta_data ->> 'school_id', '')::uuid
  )
  ON CONFLICT (id) DO NOTHING;

  -- Insert user_roles row with school_id from metadata
  INSERT INTO public.user_roles (user_id, role, school_id)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'role', 'parent')::public.app_role,
    NULLIF(NEW.raw_user_meta_data ->> 'school_id', '')::uuid
  );

  RETURN NEW;
END;
$$;

-- 2. Backfill existing user_roles rows that have school_id=NULL
--    but whose auth user has a school_id in user_metadata.
--    (Already run via API in this session — this is idempotent.)
UPDATE public.user_roles ur
SET school_id = (u.raw_user_meta_data ->> 'school_id')::uuid
FROM auth.users u
WHERE ur.user_id = u.id
  AND ur.school_id IS NULL
  AND NULLIF(u.raw_user_meta_data ->> 'school_id', '') IS NOT NULL;

-- 3. Verify: how many rows still have school_id=NULL?
--    (These should only be platform-level admins with no school.)
-- SELECT count(*) FROM public.user_roles WHERE school_id IS NULL;
