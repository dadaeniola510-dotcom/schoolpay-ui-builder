-- 0022_homework_draft_rls.sql
--
-- Fixes the homework_school_read RLS policy so that draft homework
-- (published = false) is only visible to school staff (teacher, principal,
-- owner, finance, admin, super_admin). Students and parents can only read
-- homework that has been published.
--
-- Previously, draft visibility was enforced client-side only — a student or
-- parent with a direct Supabase query could read unpublished homework. This
-- migration moves the filter into the database RLS policy so it is enforced
-- regardless of how the data is queried.
--
-- Staff (teacher/principal/owner/finance/admin/super_admin) retain full
-- access to all homework in their school, including drafts, so they can
-- review and edit unpublished assignments before publishing them.

DROP POLICY IF EXISTS "homework_school_read" ON homework;

CREATE POLICY "homework_school_read" ON homework
  FOR SELECT TO authenticated USING (
    -- The caller must be a member of the homework's school, with the same
    -- campus-scoping rules as before (staff on a specific campus see only
    -- homework for classes on their campus; owner and non-staff roles are
    -- school-wide).
    EXISTS (SELECT 1 FROM user_roles ur
             WHERE ur.user_id = auth.uid()
               AND ur.school_id = homework.school_id
               AND (ur.role NOT IN ('principal','finance','teacher')
                    OR ur.role = 'owner'
                    OR ur.campus_id IS NULL
                    OR EXISTS (SELECT 1 FROM classes c
                               WHERE c.id = homework.class_id
                                 AND c.campus_id = ur.campus_id)))
    -- AND the homework is either published (visible to everyone in the school)
    -- OR the caller is staff (who can see drafts too).
    AND (homework.published = true
         OR EXISTS (SELECT 1 FROM user_roles ur2
                    WHERE ur2.user_id = auth.uid()
                      AND ur2.school_id = homework.school_id
                      AND ur2.role IN ('teacher','principal','owner','finance','admin','super_admin')))
  );
