-- =============================================================================
-- 0003_school_homepage_settings.sql
-- Per-school homepage content & branding (drives /s/[school-slug] pages).
--
-- Schema choice: a dedicated settings table (like sms_config / email_config /
-- whatsapp_config) instead of new columns on `schools`, so the homepage feature
-- is self-contained and schools stays the identity record.
--
-- Reads are public (the homepage is public marketing content); all writes go
-- through service-role server functions guarded by requireSchoolAdmin().
-- =============================================================================

CREATE TABLE IF NOT EXISTS school_homepage_settings (
  school_id     uuid        PRIMARY KEY REFERENCES schools(id) ON DELETE CASCADE,
  display_name  text,
  tagline       text,
  primary_color text,
  address       text,
  phone         text,
  logo_url      text,
  hero_image_url text,
  campus_photos jsonb       NOT NULL DEFAULT '[]'::jsonb,
  stat_years    text,
  stat_students text,
  stat_ratio    text,
  updated_at    timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE school_homepage_settings ENABLE ROW LEVEL SECURITY;

-- Public read: the school homepage is served to anonymous visitors.
DROP POLICY IF EXISTS "Public read school homepage settings" ON school_homepage_settings;
CREATE POLICY "Public read school homepage settings"
  ON school_homepage_settings FOR SELECT
  USING (true);

-- Public bucket for school-uploaded homepage media (hero, campus photos, logo).
-- Uploads go through service-role server functions; the bucket only needs
-- public read so <img> tags on the public homepage can load the files.
INSERT INTO storage.buckets (id, name, public)
VALUES ('school-homepage-media', 'school-homepage-media', true)
ON CONFLICT (id) DO NOTHING;

-- The old single global template table is superseded by per-school settings
-- (the homepage structure is fixed; only content/branding varies per school).
DROP TABLE IF EXISTS homepage_template;
