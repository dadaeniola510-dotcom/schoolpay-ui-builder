-- Migration: teacher_subjects join table
-- Run this in the Supabase Dashboard SQL Editor.
--
-- This replaces the app_metadata workaround for teacher-subject assignments
-- with a proper database table that can be joined in reports.
--
-- After running this migration, the application code automatically detects
-- the table and uses it instead of auth user app_metadata.
-- =============================================================================

CREATE TABLE IF NOT EXISTS teacher_subjects (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id  uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subject_id  uuid        NOT NULL REFERENCES subjects(id)  ON DELETE CASCADE,
  school_id   uuid        NOT NULL REFERENCES schools(id)   ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE(teacher_id, subject_id)
);

-- Enable Row Level Security
ALTER TABLE teacher_subjects ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist (safe to re-run)
DROP POLICY IF EXISTS "ts_teachers_read_own"      ON teacher_subjects;
DROP POLICY IF EXISTS "ts_staff_read_school"      ON teacher_subjects;
DROP POLICY IF EXISTS "ts_principals_manage"       ON teacher_subjects;

-- Teachers can read their own assignments
CREATE POLICY "ts_teachers_read_own" ON teacher_subjects
  FOR SELECT
  USING ( teacher_id = auth.uid() );

-- Principals and Owners can read all assignments for their school
CREATE POLICY "ts_staff_read_school" ON teacher_subjects
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM user_roles ur
      WHERE ur.user_id   = auth.uid()
        AND ur.school_id = teacher_subjects.school_id
        AND ur.role IN ('principal', 'owner', 'finance', 'finance_staff')
    )
  );

-- Only principals and owners can insert/update/delete for their school
CREATE POLICY "ts_principals_manage" ON teacher_subjects
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM user_roles ur
      WHERE ur.user_id   = auth.uid()
        AND ur.school_id = teacher_subjects.school_id
        AND ur.role IN ('principal', 'owner')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM user_roles ur
      WHERE ur.user_id   = auth.uid()
        AND ur.school_id = teacher_subjects.school_id
        AND ur.role IN ('principal', 'owner')
    )
  );

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_ts_teacher ON teacher_subjects(teacher_id);
CREATE INDEX IF NOT EXISTS idx_ts_subject ON teacher_subjects(subject_id);
CREATE INDEX IF NOT EXISTS idx_ts_school  ON teacher_subjects(school_id);

-- =============================================================================
-- OPTIONAL: Backfill from existing app_metadata assignments
-- Run this section ONLY if you previously used the app_metadata workaround
-- and want to migrate existing assignments into the new table.
-- It is safe to run — it uses INSERT ... ON CONFLICT DO NOTHING.
-- =============================================================================

-- DO $$
-- DECLARE
--   u RECORD;
--   s RECORD;
-- BEGIN
--   FOR u IN SELECT id FROM auth.users LOOP
--     IF u.id IS NULL THEN CONTINUE; END IF;
--     IF jsonb_typeof((SELECT app_metadata->'assigned_subjects' FROM auth.users WHERE id = u.id)) = 'array' THEN
--       FOR s IN
--         SELECT value::text AS sid FROM jsonb_array_elements(
--           (SELECT app_metadata->'assigned_subjects' FROM auth.users WHERE id = u.id)
--         )
--       LOOP
--         INSERT INTO teacher_subjects (teacher_id, subject_id, school_id)
--         SELECT u.id, s.sid::uuid, sub.school_id
--         FROM subjects sub WHERE sub.id = s.sid::uuid
--         ON CONFLICT (teacher_id, subject_id) DO NOTHING;
--       END LOOP;
--     END IF;
--   END LOOP;
-- END $$;

-- =============================================================================
-- OPTIONAL: Add a column to schools for "Allow Principal to manage fees"
-- Default: false (principal does NOT have financial access unless owner enables)
-- =============================================================================

ALTER TABLE schools ADD COLUMN IF NOT EXISTS principal_fee_access boolean NOT NULL DEFAULT false;
