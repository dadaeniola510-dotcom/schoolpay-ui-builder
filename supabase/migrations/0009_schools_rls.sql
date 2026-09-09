-- =============================================================================
-- Migration 0009: Enable RLS on schools table
--
-- Previously the schools table had NO row-level security, meaning any client
-- with the anon key could read ALL schools including sensitive payment data
-- (paystack_subaccount_code, settlement_bank, account_number).
--
-- This migration enables RLS and creates a policy that allows:
--   1. Super admins to read all schools (for the platform dashboard)
--   2. Authenticated users to read only their own school
-- Anonymous access is blocked.
--
-- Writes happen server-side (service role, bypasses RLS).
-- Idempotent: safe to re-run.
-- =============================================================================

ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;

-- Drop the old blanket policies that allowed anyone to read/write all schools.
DROP POLICY IF EXISTS auth_read ON public.schools;
DROP POLICY IF EXISTS auth_write ON public.schools;
DROP POLICY IF EXISTS anon_read_active_schools ON public.schools;

-- Allow super-admins to read all schools, and school members to read their own.
DROP POLICY IF EXISTS schools_read_own_or_super ON public.schools;
CREATE POLICY schools_read_own_or_super ON public.schools
  FOR SELECT
  USING (
    -- Super admins can read all schools
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role = 'super_admin'
    )
    -- School members can read their own school
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.school_id = schools.id
    )
  );
