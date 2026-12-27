-- Run ONLY after the signed-link build (commit with NoteViewer/signed URLs) is live on main.
-- Files are then served through short-lived signed links checked against the viewer's school.
UPDATE storage.buckets SET public = false WHERE id IN ('school-notes', 'homework-files', 'shared-library');
