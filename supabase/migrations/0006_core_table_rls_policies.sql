-- =============================================================================
-- Migration 0006: RLS SELECT policies for core tables read by the browser client.
--
-- Problem: Core tables (pupils, classes, invoices, payments, homework, subjects,
-- houses) were created with RLS enabled but no SELECT policies. The browser
-- Supabase client (anon key + user session) used by hooks like useSchoolPupils,
-- useClasses, useHomework, etc. silently returned 0 rows for every query.
--
-- Server functions use the service role key (bypasses RLS), so principal-facing
-- server-side pages (admissions, etc.) worked — but any client-side data hook
-- returned empty, making the Pupils page, homework pages, and more appear blank.
--
-- This migration adds per-table SELECT policies following the same pattern as
-- the existing migrations (check user_roles for school membership).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- pupils: staff read all in their school; students read their own record;
--         parents read their linked children.
--         Staff with teacher/principal/owner role can INSERT and UPDATE.
-- ---------------------------------------------------------------------------
ALTER TABLE pupils ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "pupils_staff_read" ON pupils;
CREATE POLICY "pupils_staff_read" ON pupils
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM user_roles ur
            WHERE ur.user_id = auth.uid()
              AND ur.school_id = pupils.school_id
              AND ur.role IN ('principal','owner','finance_staff','teacher'))
  );

DROP POLICY IF EXISTS "pupils_student_read_own" ON pupils;
CREATE POLICY "pupils_student_read_own" ON pupils
  FOR SELECT USING ( student_user_id = auth.uid() );

DROP POLICY IF EXISTS "pupils_parent_read_children" ON pupils;
CREATE POLICY "pupils_parent_read_children" ON pupils
  FOR SELECT USING ( parent_id = auth.uid() );

DROP POLICY IF EXISTS "pupils_staff_write" ON pupils;
CREATE POLICY "pupils_staff_write" ON pupils
  FOR ALL USING (
    EXISTS (SELECT 1 FROM user_roles ur
            WHERE ur.user_id = auth.uid()
              AND ur.school_id = pupils.school_id
              AND ur.role IN ('principal','owner','teacher'))
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM user_roles ur
            WHERE ur.user_id = auth.uid()
              AND ur.school_id = pupils.school_id
              AND ur.role IN ('principal','owner','teacher'))
  );

-- ---------------------------------------------------------------------------
-- classes: all staff + students + parents read; principals/owners manage.
-- ---------------------------------------------------------------------------
ALTER TABLE classes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "classes_school_read" ON classes;
CREATE POLICY "classes_school_read" ON classes
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM user_roles ur
            WHERE ur.user_id = auth.uid()
              AND ur.school_id = classes.school_id)
  );

DROP POLICY IF EXISTS "classes_staff_write" ON classes;
CREATE POLICY "classes_staff_write" ON classes
  FOR ALL USING (
    EXISTS (SELECT 1 FROM user_roles ur
            WHERE ur.user_id = auth.uid()
              AND ur.school_id = classes.school_id
              AND ur.role IN ('principal','owner'))
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM user_roles ur
            WHERE ur.user_id = auth.uid()
              AND ur.school_id = classes.school_id
              AND ur.role IN ('principal','owner'))
  );

-- ---------------------------------------------------------------------------
-- invoices: staff (principal/owner/finance) + parents read for their school.
-- ---------------------------------------------------------------------------
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "invoices_staff_read" ON invoices;
CREATE POLICY "invoices_staff_read" ON invoices
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM user_roles ur
            WHERE ur.user_id = auth.uid()
              AND ur.school_id = invoices.school_id
              AND ur.role IN ('principal','owner','finance_staff'))
  );

-- Parents read invoices for their children's school
DROP POLICY IF EXISTS "invoices_parent_read" ON invoices;
CREATE POLICY "invoices_parent_read" ON invoices
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM pupils p
            WHERE p.parent_id = auth.uid()
              AND p.school_id = invoices.school_id)
  );

-- ---------------------------------------------------------------------------
-- payments: staff (principal/owner/finance) + parents read for their school.
-- ---------------------------------------------------------------------------
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "payments_staff_read" ON payments;
CREATE POLICY "payments_staff_read" ON payments
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM user_roles ur
            WHERE ur.user_id = auth.uid()
              AND ur.school_id = payments.school_id
              AND ur.role IN ('principal','owner','finance_staff'))
  );

DROP POLICY IF EXISTS "payments_parent_read" ON payments;
CREATE POLICY "payments_parent_read" ON payments
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM pupils p
            WHERE p.parent_id = auth.uid()
              AND p.school_id = payments.school_id)
  );

-- ---------------------------------------------------------------------------
-- homework: all staff + students read; teachers/principals/owners write.
--           (Draft vs published visibility is enforced at the query level —
--            useHomework(schoolId, true) adds .eq("published", true).)
-- ---------------------------------------------------------------------------
ALTER TABLE homework ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "homework_school_read" ON homework;
CREATE POLICY "homework_school_read" ON homework
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM user_roles ur
            WHERE ur.user_id = auth.uid()
              AND ur.school_id = homework.school_id)
  );

DROP POLICY IF EXISTS "homework_staff_write" ON homework;
CREATE POLICY "homework_staff_write" ON homework
  FOR ALL USING (
    EXISTS (SELECT 1 FROM user_roles ur
            WHERE ur.user_id = auth.uid()
              AND ur.school_id = homework.school_id
              AND ur.role IN ('principal','owner','teacher'))
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM user_roles ur
            WHERE ur.user_id = auth.uid()
              AND ur.school_id = homework.school_id
              AND ur.role IN ('principal','owner','teacher'))
  );

-- ---------------------------------------------------------------------------
-- subjects: all staff + students read for their school.
-- ---------------------------------------------------------------------------
ALTER TABLE subjects ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "subjects_school_read" ON subjects;
CREATE POLICY "subjects_school_read" ON subjects
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM user_roles ur
            WHERE ur.user_id = auth.uid()
              AND ur.school_id = subjects.school_id)
  );

-- ---------------------------------------------------------------------------
-- houses: all staff + students read for their school.
-- ---------------------------------------------------------------------------
ALTER TABLE houses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "houses_school_read" ON houses;
CREATE POLICY "houses_school_read" ON houses
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM user_roles ur
            WHERE ur.user_id = auth.uid()
              AND ur.school_id = houses.school_id)
  );
