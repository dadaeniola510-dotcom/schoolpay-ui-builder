-- ---------------------------------------------------------------------------
-- 0005: Admissions applications (public "Apply Now" → principal review)
--
-- Parents submit an application from the public school homepage (/s/[slug]).
-- Principals/owners review submissions on /principal/admissions and can
-- Accept (creates a real pupil — Student ID + class assignment) or Reject.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS admissions_applications (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id        uuid        NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  child_first_name text        NOT NULL,
  child_last_name  text,
  date_of_birth     date,
  parent_name      text        NOT NULL,
  parent_phone     text        NOT NULL,
  parent_email     text,
  class_id         uuid        REFERENCES classes(id) ON DELETE SET NULL,
  class_name       text,        -- denormalised so the record still shows the
                                -- class the family applied for if it's later
                                -- renamed/deleted
  message          text,
  status           text        NOT NULL DEFAULT 'pending'
                               CHECK (status IN ('pending','accepted','rejected')),
  pupil_id         uuid        REFERENCES pupils(id) ON DELETE SET NULL,
  reviewed_at      timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE admissions_applications ENABLE ROW LEVEL SECURITY;

-- Server functions write with the service-role key (bypasses RLS), so these
-- policies only guard any future direct client access. Anonymous visitors
-- never read applications (PII); only the school's admins can.
DROP POLICY IF EXISTS "staff_read_admissions" ON admissions_applications;
CREATE POLICY "staff_read_admissions"
  ON admissions_applications FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM user_roles ur
            WHERE ur.user_id = auth.uid()
              AND ur.school_id = admissions_applications.school_id
              AND ur.role IN ('principal','owner'))
  );

DROP POLICY IF EXISTS "staff_update_admissions" ON admissions_applications;
CREATE POLICY "staff_update_admissions"
  ON admissions_applications FOR UPDATE
  USING (
    EXISTS (SELECT 1 FROM user_roles ur
            WHERE ur.user_id = auth.uid()
              AND ur.school_id = admissions_applications.school_id
              AND ur.role IN ('principal','owner'))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM user_roles ur
            WHERE ur.user_id = auth.uid()
              AND ur.school_id = admissions_applications.school_id
              AND ur.role IN ('principal','owner'))
  );

CREATE INDEX IF NOT EXISTS admissions_applications_school_created_idx
  ON admissions_applications (school_id, created_at DESC);
