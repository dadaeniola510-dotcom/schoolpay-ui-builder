-- ============================================================================
-- READ-ONLY: dump the exact current RLS policies on the core multi-tenant tables.
-- Run in the Supabase SQL Editor (Dashboard → SQL Editor → New query).
-- Paste the full output back; nothing here mutates the database.
-- ============================================================================
SELECT
  c.relname AS table_name,
  p.polname AS policy_name,
  CASE WHEN p.polpermissive THEN 'PERMISSIVE' ELSE 'RESTRICTIVE' END AS mode,
  CASE p.polcmd
    WHEN '*' THEN 'ALL' WHEN 'r' THEN 'SELECT' WHEN 'a' THEN 'INSERT'
    WHEN 'w' THEN 'UPDATE' WHEN 'd' THEN 'DELETE'
  END AS command,
  COALESCE(array_to_string(ARRAY(SELECT rolname FROM pg_roles WHERE oid = ANY(p.polroles)), ','), 'public') AS to_roles,
  pg_get_expr(p.polqual, p.polrelid) AS using_expr,
  pg_get_expr(p.polwithcheck, p.polrelid) AS with_check_expr
FROM pg_policy p
JOIN pg_class c ON c.oid = p.polrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('pupils','classes','invoices','payments','homework','subjects','houses')
ORDER BY c.relname, p.polname;

-- Also confirm RLS enabled/forced per table:
SELECT c.relname, c.relrowsecurity AS rls_enabled, c.relforcerowsecurity AS rls_forced
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('pupils','classes','invoices','payments','homework','subjects','houses')
ORDER BY c.relname;
