-- 0019_school_slug_unique.sql
-- Track the schools.slug column (already used by the public homepage resolver
-- and set on registration) and enforce uniqueness so each school maps to
-- exactly one public subdomain (https://{slug}.schoolpaylite.com.ng).
--
-- This migration is idempotent and preserves existing slugs unchanged.

-- Ensure the column exists (it is already referenced by the app; this tracks it
-- in version control for fresh databases).
alter table public.schools add column if not exists slug text;

-- Backfill any NULL/empty slugs from the school name (lowercase, URL-safe).
-- Existing non-empty slugs are NEVER renamed (we do not silently change
-- established slugs).
update public.schools
set slug = lower(
  regexp_replace(
    regexp_replace(coalesce(name, 'school'), '[^a-zA-Z0-9]+', '-', 'g'),
    '^-+|-+$', '', 'g'
  )
)
where slug is null or btrim(slug) = '';

-- Defensive fallback for any row still without a slug (deterministic, unique
-- per school id).
update public.schools
set slug = 'school-' || left(md5(id::text), 8)
where slug is null or btrim(slug) = '';

-- Unique index: two schools can never share a public subdomain. Partial
-- (slug is not null) so a null slug never blocks inserts. If the live data
-- already contained duplicate slugs this index creation would fail — the app
-- has been verified to have no duplicates before applying.
create unique index if not exists schools_slug_unique_idx
  on public.schools (slug)
  where slug is not null;
