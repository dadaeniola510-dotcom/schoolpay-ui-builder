-- =============================================================================
-- 0025_backfill_legacy_branding_settings.sql
--
-- One-time backfill: creates a school_homepage_settings row for every school
-- that was registered BEFORE the registration fix (2026-09-17) and therefore
-- has no branding record. Schools registered after the fix always get a row
-- via register.server.ts.
--
-- Safety guarantees:
--   * NOT EXISTS clause → never overwrites an existing settings row.
--   * Never touches existing custom branding (logo, colours, motto, etc.).
--   * Idempotent: safe to re-run (NOT EXISTS prevents duplicates).
--   * New rows get column defaults: branding_enabled=true, show_powered_by=true.
--   * display_name is set to the school's canonical name (schools.name).
--
-- This is the same INSERT pattern recommended in the batch 3 task spec.
-- =============================================================================

INSERT INTO public.school_homepage_settings (
  school_id,
  display_name,
  branding_enabled,
  show_powered_by
)
SELECT
  s.id,
  s.name,
  true,
  true
FROM public.schools s
WHERE NOT EXISTS (
  SELECT 1
  FROM public.school_homepage_settings h
  WHERE h.school_id = s.id
);
