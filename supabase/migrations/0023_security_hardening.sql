-- =============================================================================
-- 0023_security_hardening.sql
--
-- Security hardening for tables NOT covered by previous RLS migrations
-- (0001-0022).  These tables were created outside the migration system and
-- may carry blanket policies (USING(true) / WITH CHECK(true)) from the
-- initial database setup.
--
-- Tables addressed:
--   announcements        — school-scoped SELECT, staff INSERT, no UPDATE/DELETE
--   calendar_events      — school-scoped SELECT, staff INSERT, no UPDATE/DELETE
--   training_videos      — public SELECT (published=true only), no client writes
--   shared_library_files — authenticated SELECT, no client writes
--   help_requests        — school-scoped SELECT, no client writes (unused table)
--   reminder_log         — no policies (service-role only)
--
-- All other tables were already hardened by migrations 0001-0022 and are
-- NOT modified here.
--
-- Idempotent: uses DO blocks to drop ALL existing policies before recreating.
-- =============================================================================

-- ============================================================================
-- 1. announcements — school-scoped SELECT, staff INSERT, no UPDATE/DELETE
-- ============================================================================
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE pol RECORD;
BEGIN
  FOR pol IN SELECT policyname FROM pg_policies WHERE tablename = 'announcements' AND schemaname = 'public'
  LOOP EXECUTE format('DROP POLICY IF EXISTS %I ON public.announcements', pol.policyname);
  END LOOP;
END $$;

CREATE POLICY announcements_school_read ON public.announcements
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = announcements.school_id)
  );

CREATE POLICY announcements_staff_insert ON public.announcements
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = announcements.school_id
               AND ur.role IN ('principal', 'owner', 'teacher'))
  );

REVOKE INSERT, UPDATE, DELETE ON public.announcements FROM anon;

-- ============================================================================
-- 2. calendar_events — school-scoped SELECT, staff INSERT, no UPDATE/DELETE
-- ============================================================================
ALTER TABLE public.calendar_events ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE pol RECORD;
BEGIN
  FOR pol IN SELECT policyname FROM pg_policies WHERE tablename = 'calendar_events' AND schemaname = 'public'
  LOOP EXECUTE format('DROP POLICY IF EXISTS %I ON public.calendar_events', pol.policyname);
  END LOOP;
END $$;

CREATE POLICY calendar_events_school_read ON public.calendar_events
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = calendar_events.school_id)
  );

CREATE POLICY calendar_events_staff_insert ON public.calendar_events
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = calendar_events.school_id
               AND ur.role IN ('principal', 'owner', 'teacher'))
  );

REVOKE INSERT, UPDATE, DELETE ON public.calendar_events FROM anon;

-- ============================================================================
-- 3. training_videos — public SELECT (published=true), no client writes
-- ============================================================================
-- Platform-wide tutorial videos (no school_id).  Public read is intentional.
ALTER TABLE public.training_videos ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE pol RECORD;
BEGIN
  FOR pol IN SELECT policyname FROM pg_policies WHERE tablename = 'training_videos' AND schemaname = 'public'
  LOOP EXECUTE format('DROP POLICY IF EXISTS %I ON public.training_videos', pol.policyname);
  END LOOP;
END $$;

CREATE POLICY training_videos_public_read ON public.training_videos
  FOR SELECT USING (published = true);

REVOKE INSERT, UPDATE, DELETE ON public.training_videos FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.training_videos FROM authenticated;

-- ============================================================================
-- 4. shared_library_files — authenticated SELECT, no client writes
-- ============================================================================
-- Platform-wide shared resource library (no school_id).
ALTER TABLE public.shared_library_files ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE pol RECORD;
BEGIN
  FOR pol IN SELECT policyname FROM pg_policies WHERE tablename = 'shared_library_files' AND schemaname = 'public'
  LOOP EXECUTE format('DROP POLICY IF EXISTS %I ON public.shared_library_files', pol.policyname);
  END LOOP;
END $$;

CREATE POLICY shared_library_auth_read ON public.shared_library_files
  FOR SELECT TO authenticated USING (true);

REVOKE INSERT, UPDATE, DELETE ON public.shared_library_files FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.shared_library_files FROM authenticated;

-- ============================================================================
-- 5. help_requests — school-scoped SELECT, no client writes
-- ============================================================================
ALTER TABLE public.help_requests ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE pol RECORD;
BEGIN
  FOR pol IN SELECT policyname FROM pg_policies WHERE tablename = 'help_requests' AND schemaname = 'public'
  LOOP EXECUTE format('DROP POLICY IF EXISTS %I ON public.help_requests', pol.policyname);
  END LOOP;
END $$;

CREATE POLICY help_requests_school_read ON public.help_requests
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = help_requests.school_id)
  );

REVOKE INSERT, UPDATE, DELETE ON public.help_requests FROM anon;

-- ============================================================================
-- 6. reminder_log — no policies (service-role only)
-- ============================================================================
ALTER TABLE public.reminder_log ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE pol RECORD;
BEGIN
  FOR pol IN SELECT policyname FROM pg_policies WHERE tablename = 'reminder_log' AND schemaname = 'public'
  LOOP EXECUTE format('DROP POLICY IF EXISTS %I ON public.reminder_log', pol.policyname);
  END LOOP;
END $$;

-- No policies — service-role only.
REVOKE ALL ON public.reminder_log FROM anon;
REVOKE ALL ON public.reminder_log FROM authenticated;
