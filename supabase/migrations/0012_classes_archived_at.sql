-- Migration 0012: Add archived_at to classes for soft-delete (archive) support.
-- Matches the pattern used on the campuses table (migration 0010).

ALTER TABLE classes ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

-- All existing classes are active (archived_at = NULL is the default).
-- No backfill needed.
