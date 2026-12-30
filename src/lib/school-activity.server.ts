/** Activity log for a school: who did what, readable by the owner and principal. */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireAuth } from "./auth-guard.server";

function svc() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  return createClient(m ? `https://${m[1]}.supabase.co` : url, key, { auth: { persistSession: false } });
}

export type ActivityRow = { id: string; at: string; actor: string; action: string; detail: string | null };

const LABELS: Record<string, string> = {
  fee_override_requested: "Requested a fee change",
  fee_override_approved: "Approved a fee change",
  fee_override_declined: "Declined a fee change",
  past_paper_uploaded: "Uploaded a past paper",
  past_paper_deleted: "Deleted a past paper",
  class_archived: "Archived a class",
  class_restored: "Restored a class",
  class_deleted: "Deleted a class",
  exam_started: "Started an exam",
  exam_closed: "Closed an exam",
  exam_approved: "Approved an exam",
  results_published: "Published exam results",
  results_unpublished: "Unpublished exam results",
};

export function labelFor(action: string) {
  return LABELS[action] ?? action.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
}

export const getSchoolActivityServer = createServerFn({ method: "POST" })
  .validator((input: { limit?: number }) => input)
  .handler(async ({ data }): Promise<{ ok: true; rows: ActivityRow[] } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return auth;
    if (!auth.user.schoolId || !["owner", "principal"].includes(auth.user.role)) {
      return { ok: false, error: "Only the owner or principal can see the activity log." };
    }
    const sb = svc();
    const { data: rows } = await sb
      .from("audit_log")
      .select("id, actor, action, entity, meta, created_at")
      .eq("school_id", auth.user.schoolId)
      .order("created_at", { ascending: false })
      .limit(Math.min(data.limit ?? 150, 300));
    const list = rows ?? [];
    const ids = [...new Set(list.map((r) => r.actor).filter(Boolean))] as string[];
    const { data: profs } = ids.length ? await sb.from("profiles").select("id, full_name, email").in("id", ids) : { data: [] as { id: string; full_name: string | null; email: string | null }[] };
    const names = new Map((profs ?? []).map((p) => [p.id, p.full_name || p.email || "A staff member"]));
    return {
      ok: true,
      rows: list.map((r) => {
        const meta = (r.meta ?? {}) as Record<string, unknown>;
        const detail = (meta["title"] as string) ?? null;
        return { id: r.id as string, at: r.created_at as string, actor: r.actor ? names.get(r.actor as string) ?? "A staff member" : "System", action: labelFor(r.action as string), detail };
      }),
    };
  });
