-- ============================================================================
-- 0030_school_type_and_multi_campus_toggle.sql
--
-- Adds two columns to the schools table:
--   - school_type: 'primary' | 'secondary' | 'combined' (nullable until the
--     Owner configures it; the diagram shows as "proposed" when NULL).
--   - multi_campus_enabled: boolean (default false). When OFF, campus
--     management UI is hidden for single-campus simplicity. When ON, the
--     owner gets campus management and campus selection.
--
-- Idempotent: safe to re-run. Uses ADD COLUMN IF NOT EXISTS.
--
-- SECURITY NOTE: The multi_campus_enabled switch is a UI/UX convenience, NOT
-- an authorization boundary. Campus-level RLS policies (migration 0010) and
-- exam campus RLS (migration 0029) enforce data isolation regardless of this
-- setting. Toggling OFF does not delete, merge, move, or reassign campus data.
-- ============================================================================

ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS school_type text
  CHECK (school_type IS NULL OR school_type IN ('primary', 'secondary', 'combined'));

ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS multi_campus_enabled boolean NOT NULL DEFAULT false;
