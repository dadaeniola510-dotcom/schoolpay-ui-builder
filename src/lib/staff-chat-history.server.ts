/**
 * Saved chats of the Principal / Teacher AI assistant: list, open, delete.
 * Each person only ever sees their own chats.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireAuth } from "./auth-guard.server";

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  return createClient(m ? `https://${m[1]}.supabase.co` : url, key, { auth: { persistSession: false } });
}

export type StaffChatSummary = { id: string; title: string; updatedAt: string; pending: boolean };
export type StaffChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  status: "pending" | "done" | "error";
  error: string | null;
};

const STALE_PENDING_MS = 150_000;

export const listStaffChatsServer = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ ok: true; chats: StaffChatSummary[] } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();
    const { data, error } = await sb
      .from("staff_ai_chats")
      .select("id,title,updated_at")
      .eq("user_id", auth.user.userId)
      .order("updated_at", { ascending: false })
      .limit(40);
    if (error) return { ok: false, error: error.message };
    const ids = (data ?? []).map((c) => c.id as string);
    const pendingIds = new Set<string>();
    if (ids.length) {
      const { data: p } = await sb.from("staff_ai_messages").select("chat_id,updated_at").in("chat_id", ids).eq("status", "pending");
      for (const r of p ?? []) {
        if (Date.now() - new Date(r.updated_at as string).getTime() < STALE_PENDING_MS) pendingIds.add(r.chat_id as string);
      }
    }
    return {
      ok: true,
      chats: (data ?? []).map((c) => ({
        id: c.id as string,
        title: (c.title as string) || "New chat",
        updatedAt: c.updated_at as string,
        pending: pendingIds.has(c.id as string),
      })),
    };
  },
);

export const getStaffChatServer = createServerFn({ method: "GET" })
  .validator((i: { chatId: string }) => i)
  .handler(async ({ data }): Promise<{ ok: true; messages: StaffChatMessage[] } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();
    const { data: chat } = await sb.from("staff_ai_chats").select("id,user_id").eq("id", data.chatId).maybeSingle();
    if (!chat || chat.user_id !== auth.user.userId) return { ok: false, error: "Chat not found." };
    const { data: rows, error } = await sb
      .from("staff_ai_messages")
      .select("id,role,content,status,error,updated_at")
      .eq("chat_id", data.chatId)
      .order("created_at", { ascending: true })
      .limit(200);
    if (error) return { ok: false, error: error.message };
    const out: StaffChatMessage[] = [];
    for (const r of rows ?? []) {
      let status = r.status as StaffChatMessage["status"];
      let err = (r.error as string | null) ?? null;
      // An answer that stopped updating was cut off (server restarted or timed out).
      if (status === "pending" && Date.now() - new Date(r.updated_at as string).getTime() > STALE_PENDING_MS) {
        status = "error";
        err = "The answer was interrupted. Tap Try again.";
        await sb.from("staff_ai_messages").update({ status, error: err }).eq("id", r.id as string);
      }
      out.push({ id: r.id as string, role: r.role as "user" | "assistant", content: (r.content as string) ?? "", status, error: err });
    }
    return { ok: true, messages: out };
  });

export const deleteStaffChatServer = createServerFn({ method: "POST" })
  .validator((i: { chatId: string }) => i)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();
    const { error } = await sb.from("staff_ai_chats").delete().eq("id", data.chatId).eq("user_id", auth.user.userId);
    return error ? { ok: false, error: error.message } : { ok: true };
  });
