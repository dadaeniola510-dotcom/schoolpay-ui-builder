-- =============================================================================
-- Migration 0008: AI Study Assistant — conversation persistence + RLS
--
-- Two tables store a student's private AI study conversations. The Gemini API
-- key is NEVER referenced here (it lives only in the server env); these tables
-- hold conversation metadata + messages, scoped to the owning student only.
--
-- Idempotent: safe to re-run.
-- =============================================================================

-- ---------------------------------------------------------------- ai_conversations
CREATE TABLE IF NOT EXISTS public.ai_conversations (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  school_id   uuid,
  title       text NOT NULL DEFAULT 'New conversation',
  mode        text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- ai_messages
CREATE TABLE IF NOT EXISTS public.ai_messages (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.ai_conversations (id) ON DELETE CASCADE,
  role            text NOT NULL,           -- 'user' | 'assistant'
  content         text NOT NULL DEFAULT '',
  sources         jsonb,                  -- [{title, uri}] from web research
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ai_messages_conversation_id_idx
  ON public.ai_messages (conversation_id, created_at);

-- ---------------------------------------------------------------- updated_at trigger
CREATE OR REPLACE FUNCTION public.touch_ai_conversation_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS ai_conversations_touch_updated_at ON public.ai_conversations;
CREATE TRIGGER ai_conversations_touch_updated_at
  BEFORE UPDATE ON public.ai_conversations
  FOR EACH ROW EXECUTE FUNCTION public.touch_ai_conversation_updated_at();

-- ---------------------------------------------------------------- RLS
ALTER TABLE public.ai_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_messages    ENABLE ROW LEVEL SECURITY;

-- A student may manage only their OWN conversations.
DROP POLICY IF EXISTS ai_conversations_owner ON public.ai_conversations;
CREATE POLICY ai_conversations_owner ON public.ai_conversations
  FOR ALL
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Messages are visible only through a conversation the student owns.
-- Writes happen server-side (service role, bypasses RLS); the browser only reads.
DROP POLICY IF EXISTS ai_messages_read_owner ON public.ai_messages;
CREATE POLICY ai_messages_read_owner ON public.ai_messages
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.ai_conversations c
      WHERE c.id = ai_messages.conversation_id
        AND c.user_id = auth.uid()
    )
  );
