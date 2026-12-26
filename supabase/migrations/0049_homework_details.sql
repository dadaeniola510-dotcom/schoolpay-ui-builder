-- Homework: where to find the work, full questions, class-given flag, attachments.
ALTER TABLE public.homework
  ADD COLUMN IF NOT EXISTS source_type text,
  ADD COLUMN IF NOT EXISTS source_ref text,
  ADD COLUMN IF NOT EXISTS questions text,
  ADD COLUMN IF NOT EXISTS given_in_class boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS attachment_urls text[] NOT NULL DEFAULT '{}';

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('homework-files', 'homework-files', true, 5242880,
        ARRAY['application/pdf','image/png','image/jpeg','image/webp'])
ON CONFLICT (id) DO NOTHING;
