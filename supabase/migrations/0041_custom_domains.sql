-- Custom school domains: connection status, unique per domain, and requests for
-- schools that want us to buy/register a domain for them.
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS custom_domain_status text NOT NULL DEFAULT 'none'
  CHECK (custom_domain_status IN ('none','pending','active'));
CREATE UNIQUE INDEX IF NOT EXISTS schools_custom_domain_unique ON public.schools (lower(custom_domain)) WHERE custom_domain IS NOT NULL AND custom_domain <> '';

CREATE TABLE IF NOT EXISTS public.domain_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  wanted_name text NOT NULL,
  note text,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','in_progress','done')),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.domain_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.domain_requests FROM anon, authenticated;
