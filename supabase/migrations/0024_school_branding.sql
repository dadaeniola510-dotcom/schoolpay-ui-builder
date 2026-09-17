-- =============================================================================
-- 0024_school_branding.sql
-- White-label school branding.
--
-- Extends the existing school_homepage_settings table (one row per school,
-- already keyed on school_id with public-read RLS) with the full branding
-- configuration: secondary/accent/background/text colours, motto, favicon,
-- branding toggle, and the plan-gated "Powered by SchoolPay Lite" switch.
--
-- Reusing school_homepage_settings (not a new table) keeps a single branding
-- record per school and avoids a second source of truth for display_name /
-- primary_color / logo_url. The schools.name column remains the canonical
-- school name; settings.display_name overrides it only for display.
--
-- Reads remain public (branding is the school's public identity — name,
-- logo, colours, motto — never private data). Writes go through service-role
-- server functions guarded by requireSchoolAdmin().
-- Idempotent: safe to re-run.
-- =============================================================================

ALTER TABLE public.school_homepage_settings
  ADD COLUMN IF NOT EXISTS secondary_color   text;
ALTER TABLE public.school_homepage_settings
  ADD COLUMN IF NOT EXISTS accent_color      text;
ALTER TABLE public.school_homepage_settings
  ADD COLUMN IF NOT EXISTS background_color  text;
ALTER TABLE public.school_homepage_settings
  ADD COLUMN IF NOT EXISTS text_color         text;
ALTER TABLE public.school_homepage_settings
  ADD COLUMN IF NOT EXISTS school_motto       text;
ALTER TABLE public.school_homepage_settings
  ADD COLUMN IF NOT EXISTS favicon_url        text;
ALTER TABLE public.school_homepage_settings
  ADD COLUMN IF NOT EXISTS branding_enabled   boolean NOT NULL DEFAULT true;
ALTER TABLE public.school_homepage_settings
  ADD COLUMN IF NOT EXISTS show_powered_by    boolean NOT NULL DEFAULT true;

-- Backfill defaults for any existing rows so they render with the platform
-- theme until a school customises. NULL leaves resolveSchoolBranding() to
-- apply the platform defaults in code, so no data backfill is strictly needed;
-- branding_enabled / show_powered_by get their column DEFAULT above.
