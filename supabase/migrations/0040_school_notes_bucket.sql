-- Class notes get their own bucket (the private school-documents bucket holds
-- verification papers). Size and type limits are enforced by storage itself.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'school-notes', 'school-notes', true, 5242880,
  ARRAY['application/pdf','image/png','image/jpeg','image/webp','text/plain',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation']
)
ON CONFLICT (id) DO UPDATE SET file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;
