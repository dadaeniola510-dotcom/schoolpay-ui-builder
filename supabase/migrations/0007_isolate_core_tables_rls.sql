-- =============================================================================
-- Migration 0007: Replace blanket auth_read/auth_write with school-isolated RLS
-- on the 7 core multi-tenant tables (pupils, classes, invoices, payments,
-- homework, subjects, houses).
--
-- PROBLEM: Live policies "auth_read" (USING true) and "auth_write" (FOR ALL
-- ... WITH CHECK true) on every core table let ANY authenticated user READ and
-- WRITE ANY school's data — a critical multi-tenant breach. This replaces them
-- with school-scoped policies: a row is visible/writable only if the caller has
-- a user_roles row whose school_id matches the row's school_id.
--
-- Schema notes (verified from the app's type mirrors + queries):
--   * All 7 tables carry a DIRECT school_id column (no indirect joins needed).
--   * pupils also has parent_id and student_user_id for parent/student narrowing.
--   * payments/invoices carry school_id directly (pupil_id is NOT needed for scoping).
--   * DB role enum value is 'finance' (NOT 'finance_staff', which was a 0006 typo).
--   * handle_new_user trigger gives every user (incl. parent/student) a user_roles
--     row with school_id, so parents/students are school members.
--
-- Writes in the app are server-side (service role, bypasses RLS). These write
-- policies therefore close the direct-client-write hole without changing how the
-- app works, while keeping any hypothetical client write school-scoped.
--
-- Idempotent: safe to re-run. Drops auth_read/auth_write (the live broad ones)
-- by name, plus its own policy names, then recreates the scoped set.
-- =============================================================================

-- ---------------------------------------------------------------- pupils
ALTER TABLE pupils ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "auth_read"  ON pupils;
DROP POLICY IF EXISTS "auth_write" ON pupils;
DROP POLICY IF EXISTS "pupils_staff_read"          ON pupils;
DROP POLICY IF EXISTS "pupils_parent_read_children" ON pupils;
DROP POLICY IF EXISTS "pupils_student_read_own"   ON pupils;
DROP POLICY IF EXISTS "pupils_staff_write"        ON pupils;

-- Staff (principal/owner/finance/teacher) read all pupils in their school.
CREATE POLICY "pupils_staff_read" ON pupils
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = pupils.school_id
               AND ur.role IN ('principal','owner','finance','teacher'))
  );
-- Parents read only their own linked children.
CREATE POLICY "pupils_parent_read_children" ON pupils
  FOR SELECT TO authenticated USING ( parent_id = auth.uid() );
-- Students read only their own record.
CREATE POLICY "pupils_student_read_own" ON pupils
  FOR SELECT TO authenticated USING ( student_user_id = auth.uid() );
-- Staff (principal/owner/teacher) may write only within their school.
CREATE POLICY "pupils_staff_write" ON pupils
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = pupils.school_id
               AND ur.role IN ('principal','owner','teacher'))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = pupils.school_id
               AND ur.role IN ('principal','owner','teacher'))
  );

-- ---------------------------------------------------------------- classes
ALTER TABLE classes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "auth_read"  ON classes;
DROP POLICY IF EXISTS "auth_write" ON classes;
DROP POLICY IF EXISTS "classes_school_read" ON classes;
DROP POLICY IF EXISTS "classes_staff_write" ON classes;

-- Any school member (staff + parents + students) reads classes in their school.
CREATE POLICY "classes_school_read" ON classes
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = classes.school_id)
  );
-- Principals/owners may write only within their school.
CREATE POLICY "classes_staff_write" ON classes
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = classes.school_id
               AND ur.role IN ('principal','owner'))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = classes.school_id
               AND ur.role IN ('principal','owner'))
  );

-- ---------------------------------------------------------------- invoices
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "auth_read"  ON invoices;
DROP POLICY IF EXISTS "auth_write" ON invoices;
DROP POLICY IF EXISTS "invoices_staff_read"  ON invoices;
DROP POLICY IF EXISTS "invoices_parent_read" ON invoices;
DROP POLICY IF EXISTS "invoices_staff_write" ON invoices;

-- Staff (principal/owner/finance) read invoices in their school.
CREATE POLICY "invoices_staff_read" ON invoices
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = invoices.school_id
               AND ur.role IN ('principal','owner','finance'))
  );
-- Parents read invoices for their children's school only.
CREATE POLICY "invoices_parent_read" ON invoices
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM pupils p
             WHERE p.parent_id = auth.uid()
               AND p.school_id = invoices.school_id)
  );
-- Staff (principal/owner/finance) may write only within their school.
CREATE POLICY "invoices_staff_write" ON invoices
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = invoices.school_id
               AND ur.role IN ('principal','owner','finance'))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = invoices.school_id
               AND ur.role IN ('principal','owner','finance'))
  );

-- ---------------------------------------------------------------- payments
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "auth_read"  ON payments;
DROP POLICY IF EXISTS "auth_write" ON payments;
DROP POLICY IF EXISTS "payments_staff_read"  ON payments;
DROP POLICY IF EXISTS "payments_parent_read" ON payments;
DROP POLICY IF EXISTS "payments_staff_write" ON payments;

-- Staff (principal/owner/finance) read payments in their school.
CREATE POLICY "payments_staff_read" ON payments
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = payments.school_id
               AND ur.role IN ('principal','owner','finance'))
  );
-- Parents read payments for their children's school only.
CREATE POLICY "payments_parent_read" ON payments
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM pupils p
             WHERE p.parent_id = auth.uid()
               AND p.school_id = payments.school_id)
  );
-- Staff (principal/owner/finance) may write only within their school.
CREATE POLICY "payments_staff_write" ON payments
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = payments.school_id
               AND ur.role IN ('principal','owner','finance'))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = payments.school_id
               AND ur.role IN ('principal','owner','finance'))
  );

-- ---------------------------------------------------------------- homework
ALTER TABLE homework ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "auth_read"  ON homework;
DROP POLICY IF EXISTS "auth_write" ON homework;
DROP POLICY IF EXISTS "homework_school_read" ON homework;
DROP POLICY IF EXISTS "homework_staff_write" ON homework;

-- Any school member reads homework in their school (draft visibility stays a
-- query-level concern, unchanged from the existing design).
CREATE POLICY "homework_school_read" ON homework
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = homework.school_id)
  );
-- Teachers/principals/owners may write only within their school.
CREATE POLICY "homework_staff_write" ON homework
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = homework.school_id
               AND ur.role IN ('principal','owner','teacher'))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = homework.school_id
               AND ur.role IN ('principal','owner','teacher'))
  );

-- ---------------------------------------------------------------- subjects
ALTER TABLE subjects ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "auth_read"  ON subjects;
DROP POLICY IF EXISTS "auth_write" ON subjects;
DROP POLICY IF EXISTS "subjects_school_read" ON subjects;
DROP POLICY IF EXISTS "subjects_staff_write" ON subjects;

-- Any school member reads subjects in their school.
CREATE POLICY "subjects_school_read" ON subjects
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = subjects.school_id)
  );
-- Principals/owners may write only within their school.
CREATE POLICY "subjects_staff_write" ON subjects
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = subjects.school_id
               AND ur.role IN ('principal','owner'))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = subjects.school_id
               AND ur.role IN ('principal','owner'))
  );

-- ---------------------------------------------------------------- houses
ALTER TABLE houses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "auth_read"  ON houses;
DROP POLICY IF EXISTS "auth_write" ON houses;
DROP POLICY IF EXISTS "houses_school_read" ON houses;
DROP POLICY IF EXISTS "houses_staff_write" ON houses;

-- Any school member reads houses in their school.
CREATE POLICY "houses_school_read" ON houses
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = houses.school_id)
  );
-- Principals/owners may write only within their school.
CREATE POLICY "houses_staff_write" ON houses
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = houses.school_id
               AND ur.role IN ('principal','owner'))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = houses.school_id
               AND ur.role IN ('principal','owner'))
  );
