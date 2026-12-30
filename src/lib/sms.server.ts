/**
 * Paid SMS through the platform's Termii account, billed from the school's
 * credit wallet (1 credit = ₦10 by default, set in messaging_settings).
 *
 * Money safety: credits are RESERVED first, the SMS is sent, then the credits
 * are either DEBITED (sent) or RELEASED (failed). Every wallet movement has an
 * idempotency key, so a retry can never charge twice.
 *
 * Secrets: TERMII_API_KEY and TERMII_SENDER_ID are read from the server
 * environment only. They never reach the browser.
 */
import { createServerFn } from "@tanstack/react-start";

import { requireAuth } from "./auth-guard.server";
import { getPricing, messagingSvc } from "./messaging.server";
import type { CategoryKey } from "./messaging-constants";
import { normalizeNgPhone, smsSegments } from "./sms-utils";

const TERMII_BASE = () => (process.env["TERMII_BASE_URL"] ?? "https://v4.api.termii.com").replace(/\/+$/, "");

/** True once the platform owner has put the Termii key in the server environment. */
export function smsConfigured(): boolean {
  return activeProvider().configured();
}

export { normalizeNgPhone, smsSegments };

type SendOutcome = { ok: true; providerRef: string | null } | { ok: false; error: string };

async function termiiSend(to: string, text: string): Promise<SendOutcome> {
  const apiKey = process.env["TERMII_API_KEY"]?.trim();
  const from = process.env["TERMII_SENDER_ID"]?.trim();
  if (!apiKey || !from) return { ok: false, error: "SMS is not switched on yet." };
  try {
    const res = await fetch(`${TERMII_BASE()}/api/sms/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        to,
        from,
        sms: text,
        type: "plain",
        channel: process.env["TERMII_CHANNEL"]?.trim() || "generic",
        api_key: apiKey,
      }),
    });
    const json: any = await res.json().catch(() => ({}));
    if (res.ok && (json?.code === "ok" || json?.message_id)) {
      return { ok: true, providerRef: json?.message_id ?? null };
    }
    return { ok: false, error: String(json?.message ?? `SMS provider error (${res.status})`).slice(0, 200) };
  } catch {
    return { ok: false, error: "Could not reach the SMS provider." };
  }
}

/**
 * Provider seam. To move to another Nigerian SMS gateway, add one entry here
 * (configured() + send()) and set SMS_PROVIDER in the server environment.
 * Nothing else in the app (wallet, caps, UI) needs to change.
 */
type SmsProvider = {
  configured: () => boolean;
  send: (to: string, text: string) => Promise<SendOutcome>;
};

const PROVIDERS: Record<string, SmsProvider> = {
  termii: {
    configured: () => !!process.env["TERMII_API_KEY"]?.trim() && !!process.env["TERMII_SENDER_ID"]?.trim(),
    send: (to, text) => termiiSend(to, text),
  },
};

function activeProvider(): SmsProvider {
  const name = (process.env["SMS_PROVIDER"] ?? "termii").trim().toLowerCase();
  return PROVIDERS[name] ?? PROVIDERS["termii"]!;
}

export type PaidSmsResult =
  | { ok: true; credits: number; balance: number }
  | { ok: false; error: string; code: "off" | "bad_phone" | "no_credits" | "cap" | "suspended" | "duplicate" | "provider" };

/**
 * Send ONE paid SMS for a school. Callers have already checked who may send
 * and whether the parent agreed to SMS.
 */
export async function sendPaidSms(input: {
  schoolId: string;
  to: string | null | undefined;
  text: string;
  category: CategoryKey | "broadcast";
  pupilId?: string | null;
  /** Same key twice = only one SMS (e.g. one absence alert per pupil per day). */
  onceKey?: string;
  sentBy?: string | null;
}): Promise<PaidSmsResult> {
  if (!smsConfigured()) return { ok: false, code: "off", error: "SMS is not switched on yet." };
  const phone = normalizeNgPhone(input.to);
  if (!phone) return { ok: false, code: "bad_phone", error: "No valid phone number." };
  const text = input.text.trim().slice(0, 612);
  const sb = messagingSvc();
  const pricing = await getPricing();
  const credits = smsSegments(text) * pricing.smsCredits;
  if (credits === 0) return { ok: false, code: "provider", error: "Empty message." };

  // Daily safety cap per school.
  const { data: w } = await sb.from("school_wallets").select("status,daily_cap_override").eq("school_id", input.schoolId).maybeSingle();
  if (w?.status === "suspended") return { ok: false, code: "suspended", error: "Messaging is paused for this school." };
  const cap = w?.daily_cap_override ?? pricing.dailyCap;
  const { count } = await sb
    .from("message_delivery_logs")
    .select("id", { count: "exact", head: true })
    .eq("school_id", input.schoolId)
    .neq("status", "failed")
    .gte("created_at", new Date(new Date().setHours(0, 0, 0, 0)).toISOString());
  if ((count ?? 0) >= cap) return { ok: false, code: "cap", error: `Daily limit of ${cap} messages reached.` };

  // Log first (the unique index on attendance_key blocks duplicates).
  const { data: log, error: logErr } = await sb
    .from("message_delivery_logs")
    .insert({
      school_id: input.schoolId,
      channel: "sms",
      category: input.category,
      pupil_id: input.pupilId ?? null,
      attendance_key: input.onceKey ?? null,
      to_phone: phone,
      status: "queued",
      credits,
      sent_by: input.sentBy ?? null,
    })
    .select("id")
    .single();
  if (logErr || !log) {
    if (logErr?.code === "23505") return { ok: false, code: "duplicate", error: "Already sent." };
    return { ok: false, code: "provider", error: "Could not record the message." };
  }

  const reserve = await sb.rpc("wallet_apply", {
    p_school: input.schoolId,
    p_op: "reserve",
    p_credits: credits,
    p_key: `sms:${log.id}:reserve`,
    p_ref: String(log.id),
    p_meta: { category: input.category },
  });
  const r: any = reserve.data;
  if (reserve.error || !r?.ok) {
    await sb.from("message_delivery_logs").update({ status: "failed", credits: 0, error: "Not enough credits" }).eq("id", log.id);
    return { ok: false, code: "no_credits", error: "Not enough message credits. Top up to send." };
  }

  const sent = await activeProvider().send(phone, text);
  if (sent.ok) {
    const d: any = (
      await sb.rpc("wallet_apply", {
        p_school: input.schoolId,
        p_op: "debit",
        p_credits: credits,
        p_key: `sms:${log.id}:debit`,
        p_ref: String(log.id),
      })
    ).data;
    await sb.from("message_delivery_logs").update({ status: "sent", provider_ref: sent.providerRef }).eq("id", log.id);
    return { ok: true, credits, balance: d?.balance ?? r.balance ?? 0 };
  }
  await sb.rpc("wallet_apply", {
    p_school: input.schoolId,
    p_op: "release",
    p_credits: credits,
    p_key: `sms:${log.id}:release`,
    p_ref: String(log.id),
  });
  await sb.from("message_delivery_logs").update({ status: "failed", credits: 0, error: sent.error }).eq("id", log.id);
  return { ok: false, code: "provider", error: sent.error };
}

/**
 * Category SMS (absence, fee reminder, receipt...). Sends only when the owner
 * switched SMS on for that category AND the parent agreed to SMS. Never throws.
 */
export async function maybeSmsParent(input: {
  schoolId: string;
  parentUserId: string | null | undefined;
  category: CategoryKey;
  text: string;
  pupilId?: string | null;
  onceKey?: string;
}): Promise<void> {
  try {
    if (!smsConfigured() || !input.parentUserId) return;
    const sb = messagingSvc();
    const { data: pref } = await sb
      .from("notification_prefs")
      .select("sms")
      .eq("school_id", input.schoolId)
      .eq("category", input.category)
      .maybeSingle();
    if (!pref?.sms) return;
    const { data: prof } = await sb.from("profiles").select("phone,sms_consent").eq("id", input.parentUserId).maybeSingle();
    if (!prof?.sms_consent) return;
    await sendPaidSms({
      schoolId: input.schoolId,
      to: prof.phone,
      text: input.text,
      category: input.category,
      pupilId: input.pupilId,
      onceKey: input.onceKey,
    });
  } catch (e) {
    console.error("[sms] maybeSmsParent failed", e);
  }
}

/* ------------------------------------------------------------------ */
/* Principal broadcast                                                 */
/* ------------------------------------------------------------------ */

type Audience = "all" | "class" | "owing";

async function resolveRecipients(
  schoolId: string,
  audience: Audience,
  classId: string | null,
): Promise<{ parentId: string; pupilId: string; phone: string | null; consent: boolean }[]> {
  const sb = messagingSvc();
  let pupilIds: string[] | null = null;
  if (audience === "owing") {
    const { data: inv } = await sb.from("invoices").select("pupil_id").eq("school_id", schoolId).in("status", ["unpaid", "part_paid"]);
    pupilIds = [...new Set((inv ?? []).map((i: any) => i.pupil_id as string))];
    if (pupilIds.length === 0) return [];
  }
  let q = sb.from("pupils").select("id,parent_id,class_id").eq("school_id", schoolId).not("parent_id", "is", null);
  if (audience === "class" && classId) q = q.eq("class_id", classId);
  if (pupilIds) q = q.in("id", pupilIds);
  const { data: pupils } = await q;
  const parentIds = [...new Set((pupils ?? []).map((p: any) => p.parent_id as string))];
  if (parentIds.length === 0) return [];
  const { data: profs } = await sb.from("profiles").select("id,phone,sms_consent").in("id", parentIds);
  const pm = new Map((profs ?? []).map((p: any) => [p.id, p]));
  // One SMS per parent, even with several children.
  const seen = new Set<string>();
  const out: { parentId: string; pupilId: string; phone: string | null; consent: boolean }[] = [];
  for (const p of pupils ?? []) {
    const pid = (p as any).parent_id as string;
    if (seen.has(pid)) continue;
    seen.add(pid);
    const pr: any = pm.get(pid);
    out.push({ parentId: pid, pupilId: (p as any).id, phone: pr?.phone ?? null, consent: !!pr?.sms_consent });
  }
  return out;
}

export type SmsPreview = {
  ok: true;
  configured: boolean;
  recipients: number;
  noConsent: number;
  noPhone: number;
  creditsEach: number;
  creditsTotal: number;
  balance: number;
  nairaPerCredit: number;
};

async function staffAllowed(schoolId: string) {
  const auth = await requireAuth();
  if (!auth.ok) return { ok: false as const, error: auth.error };
  if (auth.user.schoolId !== schoolId || !["owner", "principal", "super_admin"].includes(auth.user.role)) {
    return { ok: false as const, error: "Only the owner or principal can send SMS." };
  }
  return { ok: true as const, user: auth.user };
}

export const previewSmsBroadcastServer = createServerFn({ method: "POST" })
  .validator((d: { schoolId: string; audience: Audience; classId?: string | null; text: string }) => d)
  .handler(async ({ data }): Promise<SmsPreview | { ok: false; error: string }> => {
    const g = await staffAllowed(data.schoolId);
    if (!g.ok) return g;
    const sb = messagingSvc();
    const [rec, pricing, wallet] = await Promise.all([
      resolveRecipients(data.schoolId, data.audience, data.classId ?? null),
      getPricing(),
      sb.from("school_wallets").select("balance").eq("school_id", data.schoolId).maybeSingle(),
    ]);
    const eligible = rec.filter((r) => r.consent && normalizeNgPhone(r.phone));
    const each = smsSegments(data.text.trim()) * pricing.smsCredits;
    return {
      ok: true,
      configured: smsConfigured(),
      recipients: eligible.length,
      noConsent: rec.filter((r) => !r.consent).length,
      noPhone: rec.filter((r) => r.consent && !normalizeNgPhone(r.phone)).length,
      creditsEach: each,
      creditsTotal: each * eligible.length,
      balance: wallet.data?.balance ?? 0,
      nairaPerCredit: pricing.nairaPerCredit,
    };
  });

export const sendSmsBroadcastServer = createServerFn({ method: "POST" })
  .validator((d: { schoolId: string; audience: Audience; classId?: string | null; text: string }) => d)
  .handler(
    async ({ data }): Promise<{ ok: true; sent: number; failed: number; skipped: number; stoppedReason?: string } | { ok: false; error: string }> => {
      const g = await staffAllowed(data.schoolId);
      if (!g.ok) return g;
      const text = data.text.trim();
      if (text.length < 5) return { ok: false, error: "Write a message first." };
      if (!smsConfigured()) return { ok: false, error: "SMS is not switched on yet." };
      const sb = messagingSvc();
      const { data: school } = await sb.from("schools").select("name").eq("id", data.schoolId).maybeSingle();
      const rec = await resolveRecipients(data.schoolId, data.audience, data.classId ?? null);
      let sent = 0;
      let failed = 0;
      let skipped = 0;
      let stoppedReason: string | undefined;
      for (const r of rec) {
        if (!r.consent || !normalizeNgPhone(r.phone)) {
          skipped++;
          continue;
        }
        const res = await sendPaidSms({
          schoolId: data.schoolId,
          to: r.phone,
          text: text.replaceAll("{{school_name}}", school?.name ?? "your school"),
          category: "broadcast",
          pupilId: r.pupilId,
          sentBy: g.user.userId,
        });
        if (res.ok) sent++;
        else if (res.code === "no_credits" || res.code === "cap" || res.code === "suspended") {
          stoppedReason = res.error;
          break;
        } else failed++;
      }
      await sb.from("audit_log").insert({
        actor: g.user.userId,
        school_id: data.schoolId,
        action: "sms_broadcast",
        entity: "sms",
        entity_id: null,
        meta: { audience: data.audience, sent, failed, skipped },
      });
      return { ok: true, sent, failed, skipped, stoppedReason };
    },
  );

/** Recent SMS history for the principal (no message bodies, just status and cost). */
export const getSmsHistoryServer = createServerFn({ method: "POST" })
  .validator((d: { schoolId: string }) => d)
  .handler(async ({ data }) => {
    const g = await staffAllowed(data.schoolId);
    if (!g.ok) return g;
    const { data: rows } = await messagingSvc()
      .from("message_delivery_logs")
      .select("id,category,status,credits,error,created_at")
      .eq("school_id", data.schoolId)
      .eq("channel", "sms")
      .order("created_at", { ascending: false })
      .limit(30);
    return {
      ok: true as const,
      configured: smsConfigured(),
      rows: (rows ?? []).map((r: any) => ({
        id: r.id as string,
        category: r.category as string,
        status: r.status as string,
        credits: r.credits as number,
        error: (r.error ?? null) as string | null,
        createdAt: r.created_at as string,
      })),
    };
  });
