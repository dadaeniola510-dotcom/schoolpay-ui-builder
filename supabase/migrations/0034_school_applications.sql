-- ============================================================================
-- 0034_school_applications.sql
--
-- Stores everything a school submits at sign-up in a real table (previously the
-- CAC/MOE details only lived in the owner's auth user_metadata), and tracks the
-- review status so the owner can see it after logging in.
--
-- Also makes the `school-documents` bucket PRIVATE: CAC certificates and MOE
-- approvals were readable by anyone holding the URL. Admins now view them
-- through short-lived signed URLs generated server-side.
--
-- Idempotent. Writes happen server-side (service role); clients get SELECT only.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.school_applications (
  school_id            uuid PRIMARY KEY REFERENCES public.schools(id) ON DELETE CASCADE,
  owner_user_id        uuid,
  owner_name           text,
  owner_phone          text,
  state                text,
  school_type          text CHECK (school_type IS NULL OR school_type IN ('primary','secondary','combined')),
  structure            text NOT NULL DEFAULT 'single' CHECK (structure IN ('single','multi')),
  existing_website_url text,
  estimated_pupils     integer,
  cac_number           text,
  cac_document_path    text,
  moe_number           text,
  moe_document_path    text,
  terms_accepted_at    timestamptz,
  review_status        text NOT NULL DEFAULT 'submitted'
                       CHECK (review_status IN ('submitted','in_review','approved','provisional','rejected')),
  review_note          text,
  reviewed_by          uuid,
  reviewed_at          timestamptz,
  submitted_at         timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.school_applications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS school_applications_read ON public.school_applications;
CREATE POLICY school_applications_read ON public.school_applications
  FOR SELECT TO authenticated
  USING (
    owner_user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid() AND ur.role IN ('super_admin','admin')
    )
  );

REVOKE INSERT, UPDATE, DELETE ON public.school_applications FROM anon, authenticated;
REVOKE ALL ON public.school_applications FROM anon;

-- Backfill: schools that registered before this table existed.
INSERT INTO public.school_applications (school_id, owner_user_id, estimated_pupils, review_status, submitted_at, reviewed_at)
SELECT s.id, s.created_by, s.pupil_cap,
       CASE s.status WHEN 'active' THEN 'approved' WHEN 'rejected' THEN 'rejected' ELSE 'submitted' END,
       s.created_at,
       CASE WHEN s.status IN ('active','rejected') THEN s.created_at END
FROM public.schools s
WHERE NOT EXISTS (SELECT 1 FROM public.school_applications a WHERE a.school_id = s.id);

-- Private bucket for verification documents.
UPDATE storage.buckets SET public = false WHERE id = 'school-documents';
