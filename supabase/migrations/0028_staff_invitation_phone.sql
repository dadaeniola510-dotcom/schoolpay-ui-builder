-- 0028_staff_invitation_phone.sql
--
-- Adds an optional phone column to staff_invitations so the principal's
-- phone (if provided during campus creation) is stored and later applied
-- to the profile when the invitation is completed.
--
-- Idempotent.

ALTER TABLE staff_invitations
  ADD COLUMN IF NOT EXISTS phone TEXT;
