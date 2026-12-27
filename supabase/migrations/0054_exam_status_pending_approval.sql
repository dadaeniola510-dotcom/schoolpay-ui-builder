-- The teacher 'Send for approval' flow writes status = 'pending_approval'; the enum lacked it.
ALTER TYPE public.exam_status ADD VALUE IF NOT EXISTS 'pending_approval';
