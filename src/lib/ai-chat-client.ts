/**
 * Client-side bridge for the AI Study Assistant.
 *
 * AI generation + message persistence happen on the server (POST /api/ai/chat),
 * where the Dahl/DeepSeek API key lives. Conversation list / history / rename / delete use
 * the browser Supabase client (anon key) under RLS — a student can only touch
 * their own conversations.
 */
import { getSupabase } from "./supabase";

export type AiConversation = {
  id: string;
  title: string;
  mode: string | null;
  created_at: string;
  updated_at: string;
};

export type AiSource = {
  kind: "platform" | "web";
  type?: "note" | "homework" | "library" | "past_question";
  title: string;
  uri: string;
  snippet?: string;
  domain?: string;
};

export type AiMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources: AiSource[] | null;
  created_at: string;
};

export type SearchStatus = {
  platformResults: number;
  webResults: number;
  webResearch: boolean;
  webError: string | null;
};

export type ChatStreamOptions = {
  conversationId?: string | null;
  message: string;
  mode?: string;
  webResearch?: boolean;
  action?: string;
  regenerate?: boolean;
  image?: { mimeType: string; data: string } | null;
  signal?: AbortSignal;
  onDelta?: (text: string) => void;
  onConversationId?: (id: string) => void;
  onError?: (msg: string, errorType?: "rate_limit" | "daily_quota" | "error") => void;
  onDone?: (sources: AiSource[]) => void;
  onRetry?: (seconds: number) => void;
  onSearchStatus?: (status: SearchStatus) => void;
};

/** Streams a chat turn from the server. Resolves with { conversationId, sources }. */
export async function streamChat(opts: ChatStreamOptions): Promise<{
  conversationId: string | null;
  sources: AiSource[];
  error: string | null;
}> {
  let conversationId = opts.conversationId ?? null;
  let sources: AiSource[] = [];
  let error: string | null = null;

  let resp: Response;
  try {
    resp = await fetch("/api/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        conversationId: opts.conversationId ?? null,
        message: opts.message,
        mode: opts.mode ?? "",
        webResearch: !!opts.webResearch,
        action: opts.action ?? "",
        regenerate: !!opts.regenerate,
        image: opts.image ?? null,
      }),
      signal: opts.signal ?? null,
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") return { conversationId, sources, error: "stopped" };
    return { conversationId, sources, error: "Could not reach the AI service." };
  }

  if (!resp.ok || !resp.body) {
    let msg = `Request failed (${resp.status}).`;
    try {
      const j = await resp.json();
      if (j?.error) msg = j.error;
    } catch {
      /* ignore */
    }
    return { conversationId, sources, error: msg };
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  for (;;) {
    let read: ReadableStreamReadResult<Uint8Array>;
    try {
      read = await reader.read();
    } catch {
      break;
    }
    if (read.done) break;
    buffer += decoder.decode(read.value, { stream: true });
    let nl: number;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (!line.startsWith("data:")) continue;
      let payload: Record<string, unknown>;
      try {
        payload = JSON.parse(line.slice(5).trim());
      } catch {
        continue;
      }
      if (typeof payload["conversationId"] === "string" && !conversationId) {
        conversationId = payload["conversationId"];
        opts.onConversationId?.(conversationId);
      }
      if (typeof payload["d"] === "string") opts.onDelta?.(payload["d"] as string);
      if (typeof payload["retry"] === "number") opts.onRetry?.(payload["retry"] as number);
      if (payload["searchStatus"] && typeof payload["searchStatus"] === "object") {
        opts.onSearchStatus?.(payload["searchStatus"] as SearchStatus);
      }
      if (typeof payload["error"] === "string") {
        error = payload["error"] as string;
        const et = payload["errorType"];
        const errorType =
          et === "rate_limit" ? "rate_limit" : et === "daily_quota" ? "daily_quota" : "error";
        opts.onError?.(error, errorType);
      }
      if (payload["done"] === true) {
        const s = payload["sources"];
        if (Array.isArray(s)) {
          sources = s as AiSource[];
          opts.onDone?.(sources);
        }
      }
    }
  }

  return { conversationId, sources, error };
}

/* ----------------------------- Conversation CRUD ----------------------------- */

export async function listConversations(): Promise<AiConversation[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from("ai_conversations")
    .select("id, title, mode, created_at, updated_at")
    .order("updated_at", { ascending: false })
    .limit(100);
  if (error) return [];
  return (data ?? []) as AiConversation[];
}

export async function getConversationMessages(id: string): Promise<AiMessage[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from("ai_messages")
    .select("id, role, content, sources, created_at")
    .eq("conversation_id", id)
    .order("created_at", { ascending: true })
    .limit(200);
  if (error) return [];
  return (data ?? []) as AiMessage[];
}

export async function renameConversation(id: string, title: string): Promise<boolean> {
  const sb = getSupabase();
  if (!sb) return false;
  const { error } = await sb.from("ai_conversations").update({ title }).eq("id", id);
  return !error;
}

export async function deleteConversation(id: string): Promise<boolean> {
  const sb = getSupabase();
  if (!sb) return false;
  const { error } = await sb.from("ai_conversations").delete().eq("id", id);
  return !error;
}

export async function createBlankConversation(mode?: string): Promise<AiConversation | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return null;
  const { data, error } = await sb
    .from("ai_conversations")
    .insert({ user_id: u.user.id, title: "New conversation", mode: mode ?? null })
    .select("id, title, mode, created_at, updated_at")
    .single();
  if (error || !data) return null;
  return data as AiConversation;
}
