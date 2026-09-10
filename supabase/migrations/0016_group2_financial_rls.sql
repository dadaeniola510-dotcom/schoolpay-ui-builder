-- ============================================================================
-- 0016_group2_financial_rls.sql
-- Group 2: Financial Tables RLS Migration
--
-- Tables: fee_structures, fee_overrides, payment_plans, scores,
--         report_cards, report_card_settings
--
-- Design principles:
--   - TO authenticated (never public) — anon excluded
--   - No USING(true) / WITH CHECK(true) blanket policies
--   - No super_admin/admin clause (platform admins use service role)
--   - Column-level GRANT on report_cards restricts UPDATE to (published, head_remark)
--   - Class-level enforcement for parent access to fee_structures
--   - payment_plans: no policies (service-role only, table unused)
--   - No new SECURITY DEFINER functions
-- ============================================================================

-- ============================================================================
-- 1. DROP EXISTING POLICIES (13 total: 12 blanket + 1 overly permissive)
-- ============================================================================

DROP POLICY IF EXISTS auth_read ON public.fee_structures;
DROP POLICY IF EXISTS auth_write ON public.fee_structures;

DROP POLICY IF EXISTS auth_read ON public.fee_overrides;
DROP POLICY IF EXISTS auth_write ON public.fee_overrides;
DROP POLICY IF EXISTS fee_overrides_school_staff ON public.fee_overrides;

DROP POLICY IF EXISTS auth_read ON public.payment_plans;
DROP POLICY IF EXISTS auth_write ON public.payment_plans;

DROP POLICY IF EXISTS auth_read ON public.scores;
DROP POLICY IF EXISTS auth_write ON public.scores;

DROP POLICY IF EXISTS auth_read ON public.report_cards;
DROP POLICY IF EXISTS auth_write ON public.report_cards;

DROP POLICY IF EXISTS auth_read ON public.report_card_settings;
DROP POLICY IF EXISTS auth_write ON public.report_card_settings;

-- ============================================================================
-- 2. REVOKE ANON WRITE ACCESS (defense in depth on all 6 tables)
-- ============================================================================

REVOKE INSERT, UPDATE, DELETE ON public.fee_structures FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.fee_overrides FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.payment_plans FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.scores FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.report_cards FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.report_card_settings FROM anon;

-- ============================================================================
-- 3. fee_structures — SELECT only (writes via service role: saveFeeStructureServer)
-- ============================================================================

CREATE POLICY fee_structures_read
  ON public.fee_structures
  FOR SELECT TO authenticated
  USING (
    -- School staff: owner, principal, finance (school-scoped)
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.school_id = fee_structures.school_id
        AND ur.role IN ('owner', 'principal', 'finance')
    )
    OR
    -- Parents: only fee structures for their child's class (or school-wide)
    EXISTS (
      SELECT 1 FROM public.pupils p
      WHERE p.parent_id = auth.uid()
        AND p.school_id = fee_structures.school_id
        AND (fee_structures.class_id IS NULL OR p.class_id = fee_structures.class_id)
    )
  );

-- No INSERT/UPDATE/DELETE policy — all writes via service role

-- ============================================================================
-- 4. fee_overrides — SELECT only (no client writes exist)
-- ============================================================================

CREATE POLICY fee_overrides_read
  ON public.fee_overrides
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.school_id = fee_overrides.school_id
        AND ur.role IN ('owner', 'principal', 'finance')
    )
  );

-- No INSERT/UPDATE/DELETE policy — no client writes exist

-- ============================================================================
-- 5. payment_plans — NO policies (service-role only, table unused)
-- ============================================================================
-- Zero code references. With no matching policies, all client access is denied.
-- Only service_role (BYPASSRLS) can read/write.

-- ============================================================================
-- 6. scores — SELECT only (owner/principal, school-scoped)
-- ============================================================================

CREATE POLICY scores_read
  ON public.scores
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.school_id = scores.school_id
        AND ur.role IN ('owner', 'principal')
    )
  );

-- No INSERT/UPDATE/DELETE policy — teacher.scores.tsx is a placeholder (no DB access)
-- Teachers: excluded (no current code path)
-- Parents: excluded (no current code path; parents see computed scores via report cards)
-- Finance: excluded (no finance code path to scores)

-- ============================================================================
-- 7. report_cards — SELECT + restricted UPDATE (published, head_remark only)
-- ============================================================================

CREATE POLICY report_cards_read
  ON public.report_cards
  FOR SELECT TO authenticated
  USING (
    -- School staff: owner, principal (see all including drafts)
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.school_id = report_cards.school_id
        AND ur.role IN ('owner', 'principal')
    )
    OR
    -- Parents: only their child's PUBLISHED cards
    (
      report_cards.published = true
      AND EXISTS (
        SELECT 1 FROM public.pupils p
        WHERE p.parent_id = auth.uid()
          AND p.id = report_cards.pupil_id
      )
    )
  );

-- Column-level GRANT: restrict UPDATE to published + head_remark only
-- Prevents modification of school_id, pupil_id, term_id, pdf_url, created_at, id
REVOKE UPDATE ON public.report_cards FROM authenticated;
GRANT UPDATE (published, head_remark) ON public.report_cards TO authenticated;

CREATE POLICY report_cards_publish
  ON public.report_cards
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.school_id = report_cards.school_id
        AND ur.role IN ('owner', 'principal')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.school_id = report_cards.school_id
        AND ur.role IN ('owner', 'principal')
    )
  );

-- No INSERT/DELETE policy — all creates/deletes via service role

-- ============================================================================
-- 8. report_card_settings — SELECT (staff+teacher) + INSERT/UPDATE (principal)
-- ============================================================================

CREATE POLICY report_card_settings_read
  ON public.report_card_settings
  FOR SELECT TO authenticated
  USING (
    -- Staff: owner, principal (config) + teacher (grading display in teacher.scores.tsx)
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.school_id = report_card_settings.school_id
        AND ur.role IN ('owner', 'principal', 'teacher')
    )
  );

CREATE POLICY report_card_settings_insert
  ON public.report_card_settings
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.school_id = report_card_settings.school_id
        AND ur.role IN ('owner', 'principal')
    )
  );

CREATE POLICY report_card_settings_update
  ON public.report_card_settings
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.school_id = report_card_settings.school_id
        AND ur.role IN ('owner', 'principal')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.school_id = report_card_settings.school_id
        AND ur.role IN ('owner', 'principal')
    )
  );

-- No DELETE policy — all deletes via service role
-- Finance: denied (no SELECT/INSERT/UPDATE policy grants access)
-- Parents: denied
-- Students: denied
