-- =============================================================================
-- Migration 0008: Robust school-isolation fix.
--
-- WHY THIS EXISTS: 0007 dropped the broad policies by exact name ("auth_read" /
-- "auth_write") and recreated school-scoped policies. But the behavioral test
-- still showed a cross-school leak, meaning the broad permissive policy was NOT
-- removed (exact-name DROP missed it — the live name differs slightly, or 0007
-- only partially applied). With permissive policies, the broad USING(true) ORs
-- with the new school-scoped ones and "true" wins → still leaks.
--
-- FIX: drop EVERY policy on the 7 core tables (name-agnostic loop), then create
-- the correct school-scoped set. This removes whatever broad policy is live,
-- regardless of its exact name, eliminating any layering.
--
-- All 7 tables carry a direct school_id. Writes are server-side (service role,
-- bypasses RLS). DB role is 'finance' (not the 'finance_staff' typo). Parents/
-- students are school members (handle_new_user trigger) but get separate
-- narrowing on pupils/invoices/payments.
-- =============================================================================

-- Drop ALL existing policies on the 7 core tables, whatever they are named.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.relname AS tbl, p.polname AS pol
    FROM pg_policy p
    JOIN pg_class c ON c.oid = p.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname IN ('pupils','classes','invoices','payments','homework','subjects','houses')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', r.pol, r.tbl);
  END LOOP;
END $$;

-- ---------------------------------------------------------------- pupils
ALTER TABLE pupils ENABLE ROW LEVEL SECURITY;

CREATE POLICY "pupils_staff_read" ON pupils
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = pupils.school_id
               AND ur.role IN ('principal','owner','finance','teacher'))
  );
CREATE POLICY "pupils_parent_read_children" ON pupils
  FOR SELECT TO authenticated USING ( parent_id = auth.uid() );
CREATE POLICY "pupils_student_read_own" ON pupils
  FOR SELECT TO authenticated USING ( student_user_id = auth.uid() );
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

CREATE POLICY "classes_school_read" ON classes
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = classes.school_id)
  );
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

CREATE POLICY "invoices_staff_read" ON invoices
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = invoices.school_id
               AND ur.role IN ('principal','owner','finance'))
  );
CREATE POLICY "invoices_parent_read" ON invoices
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM pupils p
             WHERE p.parent_id = auth.uid()
               AND p.school_id = invoices.school_id)
  );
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

CREATE POLICY "payments_staff_read" ON payments
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = payments.school_id
               AND ur.role IN ('principal','owner','finance'))
  );
CREATE POLICY "payments_parent_read" ON payments
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM pupils p
             WHERE p.parent_id = auth.uid()
               AND p.school_id = payments.school_id)
  );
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

CREATE POLICY "homework_school_read" ON homework
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = homework.school_id)
  );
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

CREATE POLICY "subjects_school_read" ON subjects
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = subjects.school_id)
  );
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

CREATE POLICY "houses_school_read" ON houses
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = houses.school_id)
  );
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
