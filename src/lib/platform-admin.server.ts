/** Live platform numbers for the Super Admin / Admin dashboards (service role, admin-only). */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireSuperAdmin } from "./auth-guard.server";
import { tierForPupilCount } from "./pricing";

function svc() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  return createClient(m ? `https://${m[1]}.supabase.co` : url, key, { auth: { persistSession: false } });
}

export type SchoolInsight = {
  id: string;
  name: string;
  status: string;
  state: string | null;
  pupils: number;
  size: string;
  licencePaid: boolean;
  supportEndsOn: string | null;
  credits: number;
  paystackConnected: boolean;
  founding: boolean;
  createdAt: string;
};

export type PlatformOverview =
  | {
      ok: true;
      schools: { total: number; active: number; pending: number; suspended: number; rejected: number };
      pupils: number;
      licencesPaid: number;
      licenceRevenueKobo: number;
      aiRevenueKobo: number;
      creditsSoldKobo: number;
      awaitingConfirmation: number;
      renewalsDue: { id: string; name: string; endsOn: string }[];
      monthly: { month: string; revenue: number }[];
      activity: { id: string; text: string; at: string }[];
      insights: SchoolInsight[];
    }
  | { ok: false; error: string };

export const getPlatformOverviewServer = createServerFn({ method: "POST" }).handler(
  async (): Promise<PlatformOverview> => {
    const auth = await requireSuperAdmin();
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svc();

    const [schoolsR, pupilsR, subsR, payR, walletsR, auditR, appsR] = await Promise.all([
      sb.from("schools").select("id,name,status,paystack_connected,founding_member,created_at"),
      sb.from("pupils").select("school_id"),
      sb.from("subscriptions").select("school_id,licence_paid_at,current_period_end"),
      sb
        .from("payments")
        .select("school_id,amount_kobo,status,payment_type,paid_at,created_at,pupil_id")
        .is("pupil_id", null),
      sb.from("school_wallets").select("school_id,balance"),
      sb.from("audit_log").select("id,action,entity,created_at").order("created_at", { ascending: false }).limit(8),
      sb.from("school_applications").select("school_id,state")
    ]);

    const schools = (schoolsR.data ?? []) as any[];
    const pupilCount = new Map<string, number>();
    for (const p of (pupilsR.data ?? []) as any[]) pupilCount.set(p.school_id, (pupilCount.get(p.school_id) ?? 0) + 1);
    const subs = new Map(((subsR.data ?? []) as any[]).map((s) => [s.school_id, s]));
    const wallets = new Map(((walletsR.data ?? []) as any[]).map((w) => [w.school_id, w.balance ?? 0]));
    const states = new Map(((appsR.data ?? []) as any[]).map((a) => [a.school_id, a.state]));
    const payments = (payR.data ?? []) as any[];

    const count = (s: string) => schools.filter((x) => x.status === s).length;
    const ok = payments.filter((p) => p.status === "success");
    const sum = (type: string) =>
      ok.filter((p) => p.payment_type === type).reduce((t, p) => t + (p.amount_kobo ?? 0), 0);

    const monthly = new Map<string, number>();
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setDate(1);
      d.setMonth(d.getMonth() - i);
      monthly.set(d.toLocaleDateString("en-GB", { month: "short", year: "2-digit" }), 0);
    }
    for (const p of ok) {
      const when = p.paid_at ?? p.created_at;
      if (!when) continue;
      const k = new Date(when).toLocaleDateString("en-GB", { month: "short", year: "2-digit" });
      if (monthly.has(k)) monthly.set(k, (monthly.get(k) ?? 0) + (p.amount_kobo ?? 0) / 100);
    }

    const soon = Date.now() + 45 * 86400000;
    const renewalsDue = schools
      .map((s) => ({ s, sub: subs.get(s.id) as any }))
      .filter(({ s, sub }) => s.status === "active" && sub?.current_period_end && new Date(sub.current_period_end).getTime() < soon)
      .map(({ s, sub }) => ({ id: s.id, name: s.name, endsOn: sub.current_period_end as string }))
      .sort((a, b) => a.endsOn.localeCompare(b.endsOn));

    const insights: SchoolInsight[] = schools
      .map((s) => {
        const pupils = pupilCount.get(s.id) ?? 0;
        const sub = subs.get(s.id) as any;
        return {
          id: s.id,
          name: s.name ?? "—",
          status: s.status ?? "—",
          state: (states.get(s.id) as string | null) ?? null,
          pupils,
          size: tierForPupilCount(pupils).name,
          licencePaid: !!sub?.licence_paid_at,
          supportEndsOn: sub?.current_period_end ?? null,
          credits: (wallets.get(s.id) as number) ?? 0,
          paystackConnected: !!s.paystack_connected,
          founding: !!s.founding_member,
          createdAt: s.created_at,
        };
      })
      .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));

    return {
      ok: true,
      schools: {
        total: schools.length,
        active: count("active"),
        pending: count("pending"),
        suspended: count("suspended"),
        rejected: count("rejected"),
      },
      pupils: (pupilsR.data ?? []).length,
      licencesPaid: [...subs.values()].filter((s: any) => s.licence_paid_at).length,
      licenceRevenueKobo: sum("subscription"),
      aiRevenueKobo: sum("ai_premium"),
      creditsSoldKobo: sum("messaging_credits"),
      awaitingConfirmation: payments.filter((p) => p.status === "pending" && p.payment_type === "subscription").length,
      renewalsDue,
      monthly: [...monthly.entries()].map(([month, revenue]) => ({ month, revenue })),
      activity: ((auditR.data ?? []) as any[]).map((a) => ({
        id: a.id,
        text: [a.action, a.entity].filter(Boolean).join(" · "),
        at: a.created_at,
      })),
      insights,
    };
  },
);

/** Gift or correct a school's messaging credits (logged, idempotent per request). */
export const grantCreditsServer = createServerFn({ method: "POST" })
  .validator((d: { schoolId: string; credits: number; reason: string }) => d)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireSuperAdmin();
    if (!auth.ok) return { ok: false, error: auth.error };
    const credits = Math.floor(Number(data.credits));
    if (!Number.isFinite(credits) || credits < 1 || credits > 5000) return { ok: false, error: "Enter 1 to 5,000 credits." };
    if (!data.reason?.trim()) return { ok: false, error: "A reason is required." };
    const sb = svc();
    const { error } = await sb.rpc("wallet_apply", {
      p_school: data.schoolId,
      p_op: "promo",
      p_credits: credits,
      p_key: `promo:${data.schoolId}:${Date.now()}`,
      p_ref: data.reason.trim().slice(0, 120),
      p_meta: { by: auth.user.userId },
    });
    if (error) return { ok: false, error: error.message };
    await sb.from("audit_log").insert({
      actor: auth.user.userId,
      school_id: data.schoolId,
      action: `Granted ${credits} messaging credits`,
      entity: "school_wallet",
      entity_id: data.schoolId,
      meta: { reason: data.reason.trim() },
    });
    return { ok: true };
  });
