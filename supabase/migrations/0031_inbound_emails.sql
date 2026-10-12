-- 0031_inbound_emails.sql
--
-- Creates the `inbound_emails` table for the Resend inbound email webhook
-- handler (`src/lib/resend-inbound.server.ts`). Provides durable idempotency
-- (unique email_id prevents duplicate processing/forwarding on webhook
-- retries) and a record of every received inbound email for future
-- support-ticket or email-processing logic.
--
-- The table is server-only: the service role (which bypasses RLS) is the
-- only writer. No client access — REVOKE from anon and authenticated.

CREATE TABLE IF NOT EXISTS inbound_emails (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email_id     TEXT UNIQUE NOT NULL,          -- Resend's email_id from the webhook payload
  message_id   TEXT,                          -- SMTP Message-ID header
  from_email   TEXT,                          -- Original sender ("Name <addr>")
  to_emails    TEXT[] DEFAULT '{}',           -- Recipient addresses
  subject      TEXT DEFAULT '',
  received_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  processed_at TIMESTAMPTZ,
  forwarded_at TIMESTAMPTZ,
  status       TEXT NOT NULL DEFAULT 'received',  -- received | processed | failed
  error        TEXT,                          -- Last error message (when status = 'failed')
  meta         JSONB DEFAULT '{}'::jsonb       -- Summary metadata (attachment count, content flags)
);

-- Enable RLS — only the service role (server-side) can access this table.
ALTER TABLE inbound_emails ENABLE ROW LEVEL SECURITY;

-- No policies = no client access. The service role bypasses RLS.
-- Explicitly revoke all privileges from client roles.
REVOKE ALL ON inbound_emails FROM anon, authenticated;

-- Index for status-based queries (e.g. finding failed emails for retry).
CREATE INDEX IF NOT EXISTS idx_inbound_emails_status ON inbound_emails (status);
