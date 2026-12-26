/** Platform bank-transfer option for licence / management-fee payments, plus admin-side lookups. */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireAuth, requireSuperAdmin } from "./auth-guard.server";
import { quoteBilling } from "./licence-billing.server";

function svc() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  return createClient(m ? `https://${m[1]}.supabase.co` : url, key, { auth: { persistSession: false } });
}

export type TransferSettings = {
  enabled: boolean;
  bankName: string;
  accountNumber: string;
  accountName: string;
  instructions: string;
};

async function readSettings(): Promise<TransferSettings> {
  const { data } = await svc().from("platform_payment_settings").select("*").eq("id", 1).maybeSingle();
  return {
    enabled: !!data?.transfer_enabled,
    bankName: data?.bank_name ?? "",
    accountNumber: data?.account_number ?? "",
    accountName: data?.account_name ?? "",
    instructions: data?.instructions ?? "",
  };
}

/** Admin: full settings + whether Paystack is configured (so the page never reads env in the browser). */
export const getPaymentSettingsServer = createServerFn({ method: "POST" }).handler(async () => {
  const auth = await requireSuperAdmin();
  if (!auth.ok) return { ok: false as const, error: auth.error };
  return {
    ok: true as const,
    settings: await readSettings(),
    paystackConfigured: !!process.env["PAYSTACK_SECRET_KEY"],
    paystackMode: (process.env["PAYSTACK_SECRET_KEY"] ?? "").startsWith("sk_live_") ? "live" : "test",
  };
});

export const saveTransferSettingsServer = createServerFn({ method: "POST" })
  .validator((d: TransferSettings) => d)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireSuperAdmin();
    if (!auth.ok) return { ok: false, error: auth.error };
    const acct = data.accountNumber.trim();
    if (data.enabled && (!data.bankName.trim() || !/^\d{10}$/.test(acct) || !data.accountName.trim())) {
      return { ok: false, error: "To switch transfer on, enter the bank name, a 10-digit account number and the account name." };
    }
    const { error } = await svc()
      .from("platform_payment_settings")
      .update({
        transfer_enabled: data.enabled,
        bank_name: data.bankName.trim() || null,
        account_number: acct || null,
        account_name: data.accountName.trim() || null,
        instructions: data.instructions.trim() || null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1);
    if (error) return { ok: false, error: error.message };
    await svc().from("audit_log").insert({
      actor: auth.user.userId,
      action: data.enabled ? "Bank transfer payments switched on" : "Bank transfer payments switched off",
      entity: "platform_settings",
      entity_id: "1",
    });
    return { ok: true };
  });

/** School owner: bank details, only when transfer is switched on. */
export const getTransferOptionServer = createServerFn({ method: "POST" }).handler(async () => {
  const auth = await requireAuth();
  if (!auth.ok) return { enabled: false as const };
  const s = await readSettings();
  if (!s.enabled) return { enabled: false as const };
  return { enabled: true as const, bankName: s.bankName, accountNumber: s.accountNumber, accountName: s.accountName, instructions: s.instructions };
});

/** School owner: "I have paid by transfer" -> creates a pending payment for an admin to confirm. */
export const reportTransferServer = createServerFn({ method: "POST" })
  .validator((d: { schoolId: string }) => d)
  .handler(async ({ data }): Promise<{ ok: true; reference: string } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    if (auth.user.schoolId !== data.schoolId || auth.user.role !== "owner") {
      return { ok: false, error: "Only the school owner can report a payment." };
    }
    if (!(await readSettings()).enabled) return { ok: false, error: "Bank transfer is not available. Please pay with Paystack." };
    const sb = svc();
    const { data: existing } = await sb
      .from("payments")
      .select("reference")
      .eq("school_id", data.schoolId)
      .eq("payment_type", "subscription")
      .eq("status", "pending")
      .is("pupil_id", null)
      .limit(1)
      .maybeSingle();
    if (existing) return { ok: true, reference: existing.reference as string };
    const quote = await quoteBilling(sb, data.schoolId, null);
    if (!quote.ok) return { ok: false, error: quote.error };
    const reference = `TRF-${Date.now().toString(36).toUpperCase()}-${data.schoolId.slice(0, 4).toUpperCase()}`;
    const { error } = await sb.from("payments").insert({
      school_id: data.schoolId,
      amount_kobo: quote.amountNaira * 100,
      channel: "bank_transfer",
      reference,
      status: "pending",
      payment_type: "subscription",
      paid_by: auth.user.userId,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true, reference };
  });

/** Audit log with real names instead of IDs. */
export const getAuditLogServer = createServerFn({ method: "POST" })
  .validator((d: { limit?: number }) => d)
  .handler(async ({ data }) => {
    const auth = await requireSuperAdmin();
    if (!auth.ok) return { ok: false as const, error: auth.error };
    const sb = svc();
    const { data: rows } = await sb
      .from("audit_log")
      .select("id,actor,school_id,action,entity,created_at")
      .order("created_at", { ascending: false })
      .limit(Math.min(data.limit ?? 100, 300));
    const list = (rows ?? []) as any[];
    const actorIds = [...new Set(list.map((r) => r.actor).filter(Boolean))];
    const schoolIds = [...new Set(list.map((r) => r.school_id).filter(Boolean))];
    const [{ data: profs }, { data: schools }] = await Promise.all([
      actorIds.length ? sb.from("profiles").select("id,full_name,email").in("id", actorIds) : Promise.resolve({ data: [] as any[] }),
      schoolIds.length ? sb.from("schools").select("id,name").in("id", schoolIds) : Promise.resolve({ data: [] as any[] }),
    ]);
    const pn = new Map((profs ?? []).map((p: any) => [p.id, p.full_name || p.email || "Unknown user"]));
    const sn = new Map((schools ?? []).map((s: any) => [s.id, s.name]));
    return {
      ok: true as const,
      rows: list.map((r) => ({
        id: r.id as string,
        at: r.created_at as string,
        actor: r.actor ? ((pn.get(r.actor) as string) ?? "Unknown user") : "System",
        school: r.school_id ? ((sn.get(r.school_id) as string) ?? null) : null,
        action: (r.action as string) ?? "—",
        entity: (r.entity as string) ?? null,
      })),
    };
  });

/** Platform staff list with names and roles. */
export const listStaffServer = createServerFn({ method: "POST" }).handler(async () => {
  const auth = await requireSuperAdmin();
  if (!auth.ok) return { ok: false as const, error: auth.error };
  const sb = svc();
  const { data: sa } = await sb.from("super_admins").select("user_id,email,created_at").order("created_at", { ascending: false });
  const ids = (sa ?? []).map((s: any) => s.user_id);
  const [{ data: profs }, { data: roles }] = await Promise.all([
    ids.length ? sb.from("profiles").select("id,full_name").in("id", ids) : Promise.resolve({ data: [] as any[] }),
    ids.length ? sb.from("user_roles").select("user_id,role").in("user_id", ids).in("role", ["admin", "super_admin"]) : Promise.resolve({ data: [] as any[] }),
  ]);
  const pn = new Map((profs ?? []).map((p: any) => [p.id, p.full_name]));
  const rl = new Map((roles ?? []).map((r: any) => [r.user_id, r.role]));
  return {
    ok: true as const,
    me: auth.user.userId,
    canManage: auth.user.role === "super_admin",
    staff: (sa ?? []).map((s: any) => ({
      userId: s.user_id as string,
      email: s.email as string,
      name: (pn.get(s.user_id) as string | null) ?? null,
      role: ((rl.get(s.user_id) as string) ?? "admin") as "admin" | "super_admin",
      createdAt: s.created_at as string,
    })),
  };
});
