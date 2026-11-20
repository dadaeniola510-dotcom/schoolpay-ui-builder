-- 0032_lock_exam_attempt_writes.sql
-- Security hardening for CBT exams. NOT YET APPLIED to the live database.
--
-- Problem: students could write directly to their own exam_attempts rows using
-- the browser (anon/authenticated) client. Because the insert policy only checked
-- "pupil is assigned", a student could create extra attempts (retakes) with a
-- custom expires_at (unlimited time), and the update policy allowed changing
-- score / percentage / passed / status / expires_at on an in-progress attempt.
--
-- Fix: all attempt writes already happen server-side (service role) in
-- src/lib/exam.server.ts (startExamServer / submitExamServer). The browser only
-- reads exam_attempts, so we remove client write access entirely.
-- Service role bypasses RLS and is unaffected.

DROP POLICY IF EXISTS exam_attempts_student_insert ON public.exam_attempts;
DROP POLICY IF EXISTS exam_attempts_student_update ON public.exam_attempts;

REVOKE INSERT, UPDATE, DELETE ON public.exam_attempts FROM anon, authenticated;

-- Read policies (student_read, parent_read, staff_read) are intentionally unchanged.
