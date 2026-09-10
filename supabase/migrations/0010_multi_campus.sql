-- =============================================================================
-- Migration 0010: Multi-Campus Management
--
-- Adds a `campuses` table and campus_id columns to `classes`, `user_roles`,
-- and `pupils`. Every school gets an automatic "Main Campus" on approval.
-- Single-campus schools are completely unaffected — campus_id stays NULL on
-- user_roles and the RLS policies fall back to school-level scoping.
--
-- Campus scoping is activated only when a user_roles row has a non-NULL
-- campus_id (i.e. the school has 2+ campuses and the Owner assigned the
-- staff member to a specific campus). Owner is ALWAYS school-wide.
--
-- Idempotent: safe to re-run. Uses IF NOT EXISTS / IF NOT EXISTS throughout.
-- =============================================================================

-- ---------------------------------------------------------------- 1. campuses table
CREATE TABLE IF NOT EXISTS campuses (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id   UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  address     TEXT,
  campus_code TEXT NOT NULL,
  is_main_campus BOOLEAN NOT NULL DEFAULT false,
  archived_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Unique campus_code per school (only among non-archived campuses)
CREATE UNIQUE INDEX IF NOT EXISTS campuses_school_code_unique
  ON campuses (school_id, campus_code)
  WHERE archived_at IS NULL;

-- Enable RLS: school members can read their school's campuses; only owners write.
ALTER TABLE campuses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "campuses_school_read" ON campuses;
CREATE POLICY "campuses_school_read" ON campuses
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = campuses.school_id)
  );

DROP POLICY IF EXISTS "campuses_owner_write" ON campuses;
CREATE POLICY "campuses_owner_write" ON campuses
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = campuses.school_id
               AND ur.role = 'owner')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = campuses.school_id
               AND ur.role = 'owner')
  );

-- ---------------------------------------------------------------- 2. Add campus_id columns
ALTER TABLE classes    ADD COLUMN IF NOT EXISTS campus_id UUID REFERENCES campuses(id) ON DELETE SET NULL;
ALTER TABLE user_roles ADD COLUMN IF NOT EXISTS campus_id UUID REFERENCES campuses(id) ON DELETE SET NULL;
ALTER TABLE pupils     ADD COLUMN IF NOT EXISTS campus_id UUID REFERENCES campuses(id) ON DELETE SET NULL;

-- ---------------------------------------------------------------- 3. Backfill Main Campus for every school
INSERT INTO campuses (school_id, name, campus_code, is_main_campus)
SELECT s.id, 'Main Campus', 'MAIN', true
FROM schools s
WHERE NOT EXISTS (
  SELECT 1 FROM campuses c WHERE c.school_id = s.id AND c.is_main_campus = true
);

-- ---------------------------------------------------------------- 4. Backfill classes.campus_id → Main Campus
UPDATE classes
SET campus_id = mc.id
FROM (
  SELECT school_id, id AS campus_id
  FROM campuses
  WHERE is_main_campus = true
) mc
WHERE classes.school_id = mc.school_id
  AND classes.campus_id IS NULL;

-- ---------------------------------------------------------------- 5. Backfill pupils.campus_id → Main Campus
UPDATE pupils
SET campus_id = mc.id
FROM (
  SELECT school_id, id AS campus_id
  FROM campuses
  WHERE is_main_campus = true
) mc
WHERE pupils.school_id = mc.school_id
  AND pupils.campus_id IS NULL;

-- ---------------------------------------------------------------- 6. Recreate RLS policies with campus scoping
--
-- Pattern: for staff roles (principal/finance/teacher), add:
--   AND (ur.campus_id IS NULL OR <campus-match>)
-- Owner is excluded from the campus check (always school-wide).
-- Parent/student keep school-level scoping (narrowed by their own children).
--
-- Tables with direct campus_id:  pupils, classes
-- Tables with indirect campus:   invoices/payments (via pupils), homework (via classes)
-- Tables staying school-level:   subjects, houses (shared resources)

-- ---------------------------------------------------------------- pupils
DROP POLICY IF EXISTS "pupils_staff_read" ON pupils;
DROP POLICY IF EXISTS "pupils_staff_write" ON pupils;

-- Staff read: campus-scoped for principal/finance/teacher; owner sees all.
CREATE POLICY "pupils_staff_read" ON pupils
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = pupils.school_id
               AND ur.role IN ('principal','owner','finance','teacher')
               AND (ur.role = 'owner'
                    OR ur.campus_id IS NULL
                    OR ur.campus_id = pupils.campus_id))
  );

-- Staff write: campus-scoped for principal/teacher; owner writes anywhere.
CREATE POLICY "pupils_staff_write" ON pupils
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = pupils.school_id
               AND ur.role IN ('principal','owner','teacher')
               AND (ur.role = 'owner'
                    OR ur.campus_id IS NULL
                    OR ur.campus_id = pupils.campus_id))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = pupils.school_id
               AND ur.role IN ('principal','owner','teacher')
               AND (ur.role = 'owner'
                    OR ur.campus_id IS NULL
                    OR ur.campus_id = pupils.campus_id))
  );

-- ---------------------------------------------------------------- classes
DROP POLICY IF EXISTS "classes_school_read" ON classes;
DROP POLICY IF EXISTS "classes_staff_write" ON classes;

-- Read: campus-scoped for staff; any school member for non-staff (parent/student).
CREATE POLICY "classes_school_read" ON classes
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = classes.school_id
               AND (ur.role NOT IN ('principal','finance','teacher')
                    OR ur.role = 'owner'
                    OR ur.campus_id IS NULL
                    OR ur.campus_id = classes.campus_id))
  );

-- Write: campus-scoped for principal; owner writes anywhere.
CREATE POLICY "classes_staff_write" ON classes
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = classes.school_id
               AND ur.role IN ('principal','owner')
               AND (ur.role = 'owner'
                    OR ur.campus_id IS NULL
                    OR ur.campus_id = classes.campus_id))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = classes.school_id
               AND ur.role IN ('principal','owner')
               AND (ur.role = 'owner'
                    OR ur.campus_id IS NULL
                    OR ur.campus_id = classes.campus_id))
  );

-- ---------------------------------------------------------------- invoices
DROP POLICY IF EXISTS "invoices_staff_read" ON invoices;
DROP POLICY IF EXISTS "invoices_staff_write" ON invoices;

-- Staff read: campus-scoped for principal/finance via pupil; owner sees all.
CREATE POLICY "invoices_staff_read" ON invoices
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = invoices.school_id
               AND ur.role IN ('principal','owner','finance')
               AND (ur.role = 'owner'
                    OR ur.campus_id IS NULL
                    OR EXISTS (SELECT 1 FROM pupils p
                               WHERE p.id = invoices.pupil_id
                                 AND p.campus_id = ur.campus_id)))
  );

-- Staff write: campus-scoped via pupil (matches the read policy). A
-- campus-assigned principal/finance can only write invoices whose pupil
-- belongs to their campus. Owner writes anywhere; campus_id=NULL staff are
-- school-wide (single-campus or unassigned).
CREATE POLICY "invoices_staff_write" ON invoices
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = invoices.school_id
               AND ur.role IN ('principal','owner','finance')
               AND (ur.role = 'owner'
                    OR ur.campus_id IS NULL
                    OR EXISTS (SELECT 1 FROM pupils p
                               WHERE p.id = invoices.pupil_id
                                 AND p.campus_id = ur.campus_id)))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = invoices.school_id
               AND ur.role IN ('principal','owner','finance')
               AND (ur.role = 'owner'
                    OR ur.campus_id IS NULL
                    OR EXISTS (SELECT 1 FROM pupils p
                               WHERE p.id = invoices.pupil_id
                                 AND p.campus_id = ur.campus_id)))
  );

-- ---------------------------------------------------------------- payments
DROP POLICY IF EXISTS "payments_staff_read" ON payments;
DROP POLICY IF EXISTS "payments_staff_write" ON payments;

-- Staff read: campus-scoped for principal/finance via pupil; owner sees all.
CREATE POLICY "payments_staff_read" ON payments
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = payments.school_id
               AND ur.role IN ('principal','owner','finance')
               AND (ur.role = 'owner'
                    OR ur.campus_id IS NULL
                    OR EXISTS (SELECT 1 FROM pupils p
                               WHERE p.id = payments.pupil_id
                                 AND p.campus_id = ur.campus_id)))
  );

-- Staff write: campus-scoped via pupil (matches the read policy). A
-- campus-assigned principal/finance can only write payments whose pupil
-- belongs to their campus. Owner writes anywhere; campus_id=NULL staff are
-- school-wide (single-campus or unassigned).
CREATE POLICY "payments_staff_write" ON payments
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = payments.school_id
               AND ur.role IN ('principal','owner','finance')
               AND (ur.role = 'owner'
                    OR ur.campus_id IS NULL
                    OR EXISTS (SELECT 1 FROM pupils p
                               WHERE p.id = payments.pupil_id
                                 AND p.campus_id = ur.campus_id)))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = payments.school_id
               AND ur.role IN ('principal','owner','finance')
               AND (ur.role = 'owner'
                    OR ur.campus_id IS NULL
                    OR EXISTS (SELECT 1 FROM pupils p
                               WHERE p.id = payments.pupil_id
                                 AND p.campus_id = ur.campus_id)))
  );

-- ---------------------------------------------------------------- homework
DROP POLICY IF EXISTS "homework_school_read" ON homework;
DROP POLICY IF EXISTS "homework_staff_write" ON homework;

-- Read: campus-scoped for staff via class; parent/student school-level.
CREATE POLICY "homework_school_read" ON homework
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = homework.school_id
               AND (ur.role NOT IN ('principal','finance','teacher')
                    OR ur.role = 'owner'
                    OR ur.campus_id IS NULL
                    OR EXISTS (SELECT 1 FROM classes c
                               WHERE c.id = homework.class_id
                                 AND c.campus_id = ur.campus_id)))
  );

-- Write: campus-scoped for principal/teacher via class; owner anywhere.
CREATE POLICY "homework_staff_write" ON homework
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = homework.school_id
               AND ur.role IN ('principal','owner','teacher')
               AND (ur.role = 'owner'
                    OR ur.campus_id IS NULL
                    OR EXISTS (SELECT 1 FROM classes c
                               WHERE c.id = homework.class_id
                                 AND c.campus_id = ur.campus_id)))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = homework.school_id
               AND ur.role IN ('principal','owner','teacher')
               AND (ur.role = 'owner'
                    OR ur.campus_id IS NULL
                    OR EXISTS (SELECT 1 FROM classes c
                               WHERE c.id = homework.class_id
                                 AND c.campus_id = ur.campus_id)))
  );

-- ---------------------------------------------------------------- subjects (school-level, unchanged)
-- Subjects are shared resources across campuses — no campus scoping needed.
-- Policies remain as-is from 0007.

-- ---------------------------------------------------------------- houses (school-level, unchanged)
-- Houses are shared resources across campuses — no campus scoping needed.
-- Policies remain as-is from 0007.

-- ---------------------------------------------------------------- 7. campuses RLS — principal read access
-- Principals need to read campus info for their assigned campus.
-- The campuses_school_read policy already covers this (any school member).
