/**
 * Messaging wallet, credit pricing, notification preferences and free in-app
 * notifications. Wallet movements ONLY go through the `wallet_apply` SQL
 * function (service role), so balances can never be changed from the browser.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireAuth } from "./auth-guard.server";

export function messagingSvc() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  return createClient(m ? `https://${m[1]}.supabase.co` : url, key, { auth: { persistSession: false } });
}

export const CATEGORIES = [
  { key: "fee_reminder", label: "Fee reminders", blurb: "Unpaid or part-paid fees." },
  { key: "payment_receipt", label: "Payment receipts", blurb: "Sent when a payment is confirmed." },
  { key: "absence", label: "Absence alerts", blurb: "When a pupil is marked absent." },
  { key: "results", label: "Results published", blurb: "When report cards are released." },
  { key: "announcement", label: "School announcements", blurb: "General notices to parents." },
] as const;
export type CategoryKey = (typeof CATEGORIES)[number]["key"];

/** Safe defaults: in-app always on; paid channels OFF until the owner opts in. */
export function defaultPrefs() {
  return CATEGORIES.map((c) => ({ category: c.key, in_app: true, sms: false, whatsapp: false }));
}

export type Pricing = {
  nairaPerCredit: number;
  smsCredits: number;
  whatsappCredits: number;
  minRechargeCredits: number;
  lowBalanceThreshold: number;
  dailyCap: number;
};

export async function getPricing(): Promise<Pricing> {
  const { data } = await messagingSvc().from("messaging_settings").select("*").eq("id", 1).maybeSingle();
  return {
    nairaPerCredit: Number(data?.naira_per_credit ?? 10),
    smsCredits: data?.sms_credits ?? 1,
    whatsappCredits: data?.whatsapp_credits ?? 2,
    minRechargeCredits: data?.min_recharge_credits ?? 100,
    lowBalanceThreshold: data?.low_balance_threshold ?? 20,
    dailyCap: data?.daily_cap_per_school ?? 200,
  };
}

/** Make sure the wallet exists and the one-time free starter credits are granted. */
export async function ensureWallet(schoolId: string) {
  const sb = messagingSvc();
  const { data: s } = await sb.from("messaging_settings").select("starter_credits").eq("id", 1).maybeSingle();
  const n = s?.starter_credits ?? 50;
  if (n > 0) await sb.rpc("wallet_apply", { p_school: schoolId, p_op: "starter", p_credits: n, p_key: `starter:${schoolId}`, p_ref: "starter" });
  const { data: wallet } = await sb.from("school_wallets").select("*").eq("school_id", schoolId).maybeSingle();
  return wallet;
}

/** Create free in-app notifications. Re-sending the same dedupe_key updates it instead of duplicating. */
export async function notifyUsers(input: {
  schoolId: string;
  userIds: string[];
  category: string;
  title: string;
  body?: string;
  link?: string;
  pupilId?: string;
  dedupeKey?: string;
}) {
  const ids = [...new Set(input.userIds.filter(Boolean))];
  if (ids.length === 0) return;
  const rows = ids.map((userId) => ({
    school_id: input.schoolId,
    user_id: userId,
    category: input.category,
    title: input.title,
    body: input.body ?? null,
    link: input.link ?? null,
    pupil_id: input.pupilId ?? null,
    dedupe_key: input.dedupeKey ?? null,
    read_at: null,
  }));
  const sb = messagingSvc();
  if (input.dedupeKey) {
    await sb.from("notifications").upsert(rows, { onConflict: "user_id,dedupe_key" });
  } else {
    await sb.from("notifications").insert(rows);
  }
}

async function staffOf(userId: string, schoolId: string, roles: string[]) {
  const { data } = await messagingSvc()
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("school_id", schoolId)
    .in("role", roles)
    .limit(1);
  return (data?.length ?? 0) > 0;
}

export type MessagingOverview = {
  wallet: { balance: number; reserved: number; purchased: number; promo: number; consumed: number; status: string };
  pricing: Pricing;
  packages: { id: string; name: string; credits: number; priceKobo: number }[];
  prefs: { category: string; in_app: boolean; sms: boolean; whatsapp: boolean }[];
  transactions: { id: string; type: string; delta: number; balanceAfter: number; createdAt: string; reference: string | null }[];
  sentToday: number;
  canEdit: boolean;
};

export const getMessagingOverviewServer = createServerFn({ method: "POST" })
  .validator((d: { schoolId: string }) => d)
  .handler(async ({ data }): Promise<{ ok: true; overview: MessagingOverview } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    if (auth.user.schoolId !== data.schoolId) return { ok: false, error: "Not allowed." };
    if (!(await staffOf(auth.user.userId, data.schoolId, ["owner", "principal", "finance"]))) {
      return { ok: false, error: "Not allowed." };
    }
    const sb = messagingSvc();
    const wallet = await ensureWallet(data.schoolId);
    const [pricing, pk, pr, tx, today] = await Promise.all([
      getPricing(),
      sb.from("credit_packages").select("id,name,credits,price_kobo").eq("active", true).order("sort"),
      sb.from("notification_prefs").select("category,in_app,sms,whatsapp").eq("school_id", data.schoolId),
      sb
        .from("wallet_transactions")
        .select("id,type,balance_delta,reserved_delta,balance_after,created_at,reference")
        .eq("school_id", data.schoolId)
        .order("created_at", { ascending: false })
        .limit(25),
      sb
        .from("message_delivery_logs")
        .select("id", { count: "exact", head: true })
        .eq("school_id", data.schoolId)
        .neq("status", "failed")
        .gte("created_at", new Date(new Date().setHours(0, 0, 0, 0)).toISOString()),
    ]);
    const saved = new Map((pr.data ?? []).map((p: any) => [p.category, p]));
    return {
      ok: true,
      overview: {
        wallet: {
          balance: wallet?.balance ?? 0,
          reserved: wallet?.reserved ?? 0,
          purchased: wallet?.purchased_total ?? 0,
          promo: wallet?.promo_total ?? 0,
          consumed: wallet?.consumed_total ?? 0,
          status: wallet?.status ?? "active",
        },
        pricing,
        packages: (pk.data ?? []).map((p: any) => ({ id: p.id, name: p.name, credits: p.credits, priceKobo: Number(p.price_kobo) })),
        prefs: defaultPrefs().map((d) => (saved.get(d.category) as any) ?? d),
        transactions: (tx.data ?? []).map((t: any) => ({
          id: t.id,
          type: t.type,
          delta: t.balance_delta,
          balanceAfter: t.balance_after,
          createdAt: t.created_at,
          reference: t.reference,
        })),
        sentToday: today.count ?? 0,
        canEdit: auth.user.role === "owner",
      },
    };
  });

export const saveNotificationPrefsServer = createServerFn({ method: "POST" })
  .validator((d: { schoolId: string; prefs: { category: string; in_app: boolean; sms: boolean; whatsapp: boolean }[] }) => d)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    if (auth.user.schoolId !== data.schoolId || auth.user.role !== "owner") {
      return { ok: false, error: "Only the school owner can change notification settings." };
    }
    const valid = new Set<string>(CATEGORIES.map((c) => c.key));
    const rows = data.prefs
      .filter((p) => valid.has(p.category))
      .map((p) => ({
        school_id: data.schoolId,
        category: p.category,
        in_app: true, // free channel can't be switched off
        sms: !!p.sms,
        whatsapp: false, // WhatsApp unlocks after the business is verified
        updated_at: new Date().toISOString(),
      }));
    const { error } = await messagingSvc().from("notification_prefs").upsert(rows, { onConflict: "school_id,category" });
    return error ? { ok: false, error: error.message } : { ok: true };
  });

/** A parent records (or withdraws) consent to receive SMS / WhatsApp from the school. */
export const saveMessagingConsentServer = createServerFn({ method: "POST" })
  .validator((d: { sms: boolean; whatsapp: boolean }) => d)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const { error } = await messagingSvc()
      .from("profiles")
      .update({ sms_consent: !!data.sms, whatsapp_consent: !!data.whatsapp, consent_at: new Date().toISOString() })
      .eq("id", auth.user.userId);
    return error ? { ok: false, error: error.message } : { ok: true };
  });

export const getMessagingConsentServer = createServerFn({ method: "POST" }).handler(
  async (): Promise<{ ok: true; sms: boolean; whatsapp: boolean; decided: boolean } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const { data } = await messagingSvc()
      .from("profiles")
      .select("sms_consent,whatsapp_consent,consent_at")
      .eq("id", auth.user.userId)
      .maybeSingle();
    return { ok: true, sms: !!data?.sms_consent, whatsapp: !!data?.whatsapp_consent, decided: !!data?.consent_at };
  },
);
