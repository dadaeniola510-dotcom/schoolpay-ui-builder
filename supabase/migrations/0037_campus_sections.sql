-- Sections: a combined school splits into a Primary and a Secondary section.
-- A section is a campus, so the existing campus isolation (RLS) applies.
-- The Primary section is led by a Head Teacher (a campus-scoped principal row).
ALTER TABLE public.campuses ADD COLUMN IF NOT EXISTS section text
  CHECK (section IS NULL OR section IN ('primary','secondary'));
