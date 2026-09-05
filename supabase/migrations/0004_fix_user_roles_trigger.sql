-- ============================================================
-- Migration 0004: Fix handle_new_user trigger to set school_id
-- from user_metadata instead of leaving it NULL.
--
-- ROOT CAUSE: The default Supabase trigger creates a user_roles
-- row with school_id=NULL even when the user was invited with a
-- specific school_id in user_metadata. Every downstream query
-- that fetched a single user_roles row could non-deterministically
-- pick the NULL row, causing "schoolId is null" bugs.
--
-- This migration updates the trigger function to read school_id
-- from new.raw_user_meta_data, and backfills any existing rows
-- that have school_id=NULL but whose user has school_id in metadata.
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
  INSERT INTO public.user_roles (user_id, role, school_id)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'role', 'parent'),
    -- Read school_id from user_metadata; stays NULL if not present
    -- (e.g. platform-level admin accounts that genuinely have no school).
    NULLIF(NEW.raw_user_meta_data ->> 'school_id', '')
  );
  RETURN NEW;
END;
$$;

-- 2. Backfill existing user_roles rows that have school_id=NULL
--    but whose auth user has a school_id in user_metadata.
--    This repairs rows created by the old trigger before this fix.
UPDATE public.user_roles ur
SET school_id = u.raw_user_meta_data ->> 'school_id'
FROM auth.users u
WHERE ur.user_id = u.id
  AND ur.school_id IS NULL
  AND NULLIF(u.raw_user_meta_data ->> 'school_id', '') IS NOT NULL;

-- 3. Verify: how many rows still have school_id=NULL?
--    (These should only be platform-level admins with no school.)
-- SELECT count(*) FROM public.user_roles WHERE school_id IS NULL;
