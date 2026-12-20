/** Which AI a school uses: free models for everyone, paid models with the Premium AI add-on. */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireAuth, requireSuperAdmin } from "./auth-guard.server";

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  return createClient(m ? `https://${m[1]}.supabase.co` : url, key, { auth: { persistSession: false } });
}

type Result<T> = ({ ok: true } & T) | { ok: false; error: string };
export type AiSettings = { plan: "free" | "premium"; choice: "auto" | "gemini"; premiumUntil: string | null };

export const getAiSettingsServer = createServerFn({ method: "GET" }).handler(async (): Promise<Result<AiSettings>> => {
  const auth = await requireAuth();
  if (!auth.ok) return { ok: false, error: auth.error };
  if (!auth.user.schoolId) return { ok: false, error: "No school." };
  const { data } = await svcClient().from("schools").select("ai_plan,ai_choice,ai_premium_until").eq("id", auth.user.schoolId).maybeSingle();
  const until = (data as any)?.ai_premium_until ?? null;
  const active = (data as any)?.ai_plan === "premium" && (!until || new Date(until) > new Date());
  return { ok: true, plan: active ? "premium" : "free", choice: (data as any)?.ai_choice === "gemini" ? "gemini" : "auto", premiumUntil: until };
});

export const setAiChoiceServer = createServerFn({ method: "POST" })
  .validator((input: { choice: "auto" | "gemini" }) => input)
  .handler(async ({ data }): Promise<Result<{}>> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    if (!["owner", "principal"].includes(auth.user.role) || !auth.user.schoolId) {
      return { ok: false, error: "Only the owner or principal can change this." };
    }
    const sb = svcClient();
    const { data: s } = await sb.from("schools").select("ai_plan,ai_premium_until").eq("id", auth.user.schoolId).maybeSingle();
    const until = (s as any)?.ai_premium_until;
    const premium = (s as any)?.ai_plan === "premium" && (!until || new Date(until) > new Date());
    if (data.choice === "gemini" && !premium) return { ok: false, error: "Gemini is part of Premium AI." };
    const { error } = await sb.from("schools").update({ ai_choice: data.choice }).eq("id", auth.user.schoolId);
    return error ? { ok: false, error: error.message } : { ok: true };
  });

/** Platform admin switches a school's Premium AI on/off (until payment automation is wired). */
export const setSchoolAiPlanServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string; plan: "free" | "premium"; months?: number }) => input)
  .handler(async ({ data }): Promise<Result<{}>> => {
    const auth = await requireSuperAdmin();
    if (!auth.ok) return { ok: false, error: auth.error };
    const until = data.plan === "premium" ? new Date(Date.now() + (data.months ?? 12) * 30 * 86400000).toISOString() : null;
    const patch: Record<string, unknown> = { ai_plan: data.plan, ai_premium_until: until };
    if (data.plan === "free") patch["ai_choice"] = "auto";
    const { error } = await svcClient().from("schools").update(patch).eq("id", data.schoolId);
    return error ? { ok: false, error: error.message } : { ok: true };
  });
