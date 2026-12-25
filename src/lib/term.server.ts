/** Current academic term: read by everyone in the school, set by the owner / school-wide principal. */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireAuth } from "./auth-guard.server";

function svc() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  return createClient(m ? `https://${m[1]}.supabase.co` : url, key, { auth: { persistSession: false } });
}

export const TERM_NAMES = ["First Term", "Second Term", "Third Term"] as const;

export type CurrentTerm = { id: string; name: string; session: string; startsOn: string | null; endsOn: string | null };

async function schoolIdFor(user: { userId: string; schoolId: string | null }): Promise<string | null> {
  if (user.schoolId) return user.schoolId;
  // Parents have no school on their role row: use their child's school.
  const { data } = await svc().from("pupils").select("school_id").eq("parent_id", user.userId).limit(1);
  return data?.[0]?.school_id ?? null;
}

export const getCurrentTermServer = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ ok: true; term: CurrentTerm | null; canSet: boolean } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const schoolId = await schoolIdFor(auth.user);
    if (!schoolId) return { ok: true, term: null, canSet: false };
    const sb = svc();
    const { data } = await sb
      .from("terms")
      .select("id,name,session,starts_on,ends_on")
      .eq("school_id", schoolId)
      .eq("is_current", true)
      .limit(1);
    const t = data?.[0];
    let canSet = auth.user.role === "owner";
    if (!canSet && auth.user.role === "principal") {
      // Only a school-wide principal sets the term; a head-teacher (one section) can't.
      const { data: r } = await sb
        .from("user_roles")
        .select("campus_id")
        .eq("user_id", auth.user.userId)
        .eq("school_id", schoolId)
        .eq("role", "principal");
      canSet = (r ?? []).some((x: any) => !x.campus_id);
    }
    return {
      ok: true,
      canSet,
      term: t ? { id: t.id, name: t.name, session: t.session, startsOn: t.starts_on, endsOn: t.ends_on } : null,
    };
  },
);

export const setCurrentTermServer = createServerFn({ method: "POST" })
  .validator((d: { name: string; session: string; startsOn?: string; endsOn?: string }) => d)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const schoolId = auth.user.schoolId;
    if (!schoolId) return { ok: false, error: "Your account isn't linked to a school." };
    const cur = await getCurrentTermServer();
    if (!cur.ok || !cur.canSet) return { ok: false, error: "Only the owner or the school principal can set the term." };

    if (!(TERM_NAMES as readonly string[]).includes(data.name)) return { ok: false, error: "Pick First, Second or Third Term." };
    const session = data.session.trim();
    if (!/^\d{4}\/\d{2,4}$/.test(session)) return { ok: false, error: "Session should look like 2026/27." };
    const date = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

    const sb = svc();
    const { data: existing } = await sb
      .from("terms")
      .select("id")
      .eq("school_id", schoolId)
      .eq("name", data.name)
      .eq("session", session)
      .limit(1);
    let id = existing?.[0]?.id as string | undefined;
    if (!id) {
      const { data: created, error } = await sb
        .from("terms")
        .insert({ school_id: schoolId, name: data.name, session, starts_on: date(data.startsOn), ends_on: date(data.endsOn), is_current: false })
        .select("id")
        .single();
      if (error) return { ok: false, error: error.message };
      id = created.id;
    } else {
      await sb.from("terms").update({ starts_on: date(data.startsOn), ends_on: date(data.endsOn) }).eq("id", id);
    }
    await sb.from("terms").update({ is_current: false }).eq("school_id", schoolId).neq("id", id!);
    const { error: e2 } = await sb.from("terms").update({ is_current: true }).eq("id", id!);
    if (e2) return { ok: false, error: e2.message };
    await sb.from("audit_log").insert({ school_id: schoolId, actor: auth.user.userId, action: "term_set", entity: "term", entity_id: id, meta: { name: data.name, session } }).then(() => {}, () => {});
    return { ok: true };
  });
