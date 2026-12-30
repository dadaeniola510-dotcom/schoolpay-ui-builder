/**
 * Paystack integration — server functions (run on the server, never shipped
 * to the browser). Uses PAYSTACK_SECRET_KEY + SUPABASE_SERVICE_ROLE_KEY from
 * the platform-managed env file. The browser only calls these functions; it
 * never sees the secret keys.
 */
import { feeTotalKobo } from "./fee-selections.server";
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { type PricingTier, AI_PREMIUM_YEARLY } from "./pricing";
import { requireAuth } from "./auth-guard.server";
import { paystackMode } from "./paystack-mode";
import { applyBillingPayment, quoteBilling, type BillingKind } from "./licence-billing.server";
import { generatePaystackReference, sanitizePaystackReference } from "./paystack-reference";
import { evaluateSubscriptionState } from "./subscription-lifecycle.server";
import { sendWhatsAppMessage } from "./whatsapp.server";
import { getPricing as getMessagingPricing } from "./messaging.server";

const PAYSTACK_BASE = "https://api.paystack.co";

/**
 * Build an absolute callback URL for Paystack redirects.
 *
 * Production sets `APP_URL` (e.g. https://your-domain.com) so Paystack can
 * redirect back to the live origin. In the Base44 preview environment,
 * `BASE44_PUBLIC_HOST_SUFFIX` constructs the preview URL. When neither is set
 * (local dev) the relative path is returned — Paystack requires an absolute
 * URL, so APP_URL must be configured in production.
 */
function paystackCallbackUrl(callbackPath: string): string {
  const appUrl = process.env["APP_URL"];
  if (appUrl) return `${appUrl.replace(/\/$/, "")}${callbackPath}`;
  const suffix = process.env["BASE44_PUBLIC_HOST_SUFFIX"];
  if (suffix) return `https://3000-${suffix}${callbackPath}`;
  return callbackPath;
}

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  // Tolerate a dashboard-style URL the same way the browser client does.
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

function nairaToKobo(naira: number): number {
  return Math.round(naira * 100);
}

export type InitPaymentInput = {
  email: string;
  schoolId: string;
  /**
   * Tier the school wants. Optional: when the licence is already paid and this
   * is omitted (or equals the current tier) the annual management fee is
   * charged. The AMOUNT is always computed server-side — never from the client.
   */
  plan: PricingTier | null;
  /** Path to redirect to after Paystack payment (e.g. "/principal/subscription-payment"). */
  callbackPath: string;
};

export type InitPaymentResult =
  { ok: true; authorizationUrl: string; reference: string } | { ok: false; error: string };

export const initializeSubscriptionPayment = createServerFn({ method: "POST" })
  .validator((input: InitPaymentInput) => input)
  .handler(async ({ data }): Promise<InitPaymentResult> => {
    const secret = process.env["PAYSTACK_SECRET_KEY"];
    if (!secret) return { ok: false, error: "Paystack is not configured." };

    const authSub = await requireAuth();
    if (!authSub.ok) return { ok: false, error: authSub.error };
    if (
      authSub.user.schoolId !== data.schoolId ||
      !["owner", "admin", "super_admin"].includes(authSub.user.role)
    ) {
      return { ok: false, error: "Only the school owner can pay the licence." };
    }
    const sbQuote = svcClient();
    const quote = await quoteBilling(sbQuote, data.schoolId, data.plan);
    if (!quote.ok) return { ok: false, error: quote.error };
    const amountNaira = quote.amountNaira;
    if (amountNaira <= 0) return { ok: false, error: "Nothing to pay for this plan." };

    const reference = generatePaystackReference("SPL-SUB");
    const amountKobo = nairaToKobo(amountNaira);

    // Use a clean callback URL WITHOUT the reference in the query string.
    // Paystack appends its own reference/trxref params on redirect; having
    // our own reference param too causes duplicate query params that can
    // confuse the callback handler.
    const callbackUrl = paystackCallbackUrl(data.callbackPath);

    // 1. Initialize the transaction on Paystack.
    const res = await fetch(`${PAYSTACK_BASE}/transaction/initialize`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: data.email,
        amount: amountKobo,
        reference,
        callback_url: callbackUrl,
        metadata: {
          school_id: data.schoolId,
          plan: quote.plan,
          billing_kind: quote.kind,
          amount_kobo: amountKobo,
          custom_fields: [
            { display_name: "School ID", variable_name: "school_id", value: data.schoolId },
            { display_name: "Plan", variable_name: "plan", value: quote.plan },
            { display_name: "Payment", variable_name: "billing_kind", value: quote.kind },
          ],
        },
      }),
    });
    const json: any = await res.json();
    if (!json?.status || !json?.data?.authorization_url) {
      return { ok: false, error: json?.message ?? "Paystack initialization failed." };
    }

    // No pending subscription row is written here: a management-fee or upgrade
    // payment for an already-active school must never flip it back to "trial".
    // The subscription is only changed when the payment is CONFIRMED.

    return { ok: true, authorizationUrl: json.data.authorization_url, reference };
  });

export type VerifyResult =
  { ok: true; status: string; reference: string } | { ok: false; error: string };

export const verifyPaystackPayment = createServerFn({ method: "POST" })
  .validator((input: string) => input)
  .handler(async ({ data }): Promise<VerifyResult> => {
    const secret = process.env["PAYSTACK_SECRET_KEY"];
    if (!secret) return { ok: false, error: "Paystack is not configured." };
    if (!data) return { ok: false, error: "Missing payment reference." };

    const res = await fetch(`${PAYSTACK_BASE}/transaction/verify/${encodeURIComponent(data)}`, {
      headers: { Authorization: `Bearer ${secret}` },
    });
    const json: any = await res.json();
    if (!json?.status) return { ok: false, error: json?.message ?? "Verification failed." };

    const result: any = json.data ?? {};
    const paid = result.status === "success";
    const meta = result.metadata ?? {};
    const schoolId = meta.school_id ?? result.metadata?.school_id;
    const plan = meta.plan ?? result.metadata?.plan;

    if (paid && meta.payment_type === "ai_premium") {
      await confirmAiPremiumPayment(svcClient(), result);
    } else if (paid && schoolId && plan && meta.payment_type !== "fees") {
      const sb = svcClient();
      await confirmSubscriptionPayment(sb, result);
    }

    if (paid && meta.payment_type === "fees") {
      const sb = svcClient();
      await confirmFeePayment(sb, result);
    }

    return { ok: true, status: result.status ?? "unknown", reference: data };
  });

/* ------------------------------------------------------------------ */
/* Fee payments                                                        */
/* ------------------------------------------------------------------ */

/**
 * Shared helper — finds the pupil's latest fee invoice, or creates one from
 * the class's fee structures (total only, paid 0). Used by the online
 * Paystack flow AND manual payments recorded by finance staff, so both
 * paths operate on the same invoice records.
 */
export async function findOrCreateInvoice(
  sb: ReturnType<typeof svcClient>,
  opts: { schoolId: string; pupilId: string; classId: string | null; admissionNo: string | null },
): Promise<
  | { ok: true; invoiceId: string; totalKobo: number; paidKobo: number }
  | { ok: false; error: string }
> {
  const { data: existingInvoice } = await sb
    .from("invoices")
    .select("id, total_kobo, paid_kobo")
    .eq("pupil_id", opts.pupilId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existingInvoice) {
    return {
      ok: true,
      invoiceId: existingInvoice.id,
      totalKobo: existingInvoice.total_kobo,
      paidKobo: existingInvoice.paid_kobo,
    };
  }

  // No invoice yet — total the class's fee structures, like the online flow.
  const totalKobo = await feeTotalKobo(sb, opts.schoolId, opts.pupilId, opts.classId);

  const { data: newInvoice, error: invErr } = await sb
    .from("invoices")
    .insert({
      school_id: opts.schoolId,
      pupil_id: opts.pupilId,
      reference: `INV-${sanitizePaystackReference(opts.admissionNo ?? opts.pupilId.slice(0, 8))}-${Date.now().toString(36)}`,
      total_kobo: totalKobo,
      paid_kobo: 0,
      status: "unpaid",
    })
    .select("id, total_kobo, paid_kobo")
    .single();

  if (invErr || !newInvoice) return { ok: false, error: "Could not create invoice." };
  // Carry-forward: when a new invoice is created, automatically apply any
  // available fee credit so last term's overpayment reduces this term's
  // outstanding balance. No-op when the pupil has no credit.
  await applyAvailableCredits(sb, {
    schoolId: opts.schoolId,
    pupilId: opts.pupilId,
    invoiceId: newInvoice.id,
    invoiceTotalKobo: totalKobo,
  });
  const { data: refreshed } = await sb
    .from("invoices")
    .select("paid_kobo")
    .eq("id", newInvoice.id)
    .maybeSingle();
  return {
    ok: true,
    invoiceId: newInvoice.id,
    totalKobo: newInvoice.total_kobo,
    paidKobo: refreshed?.paid_kobo ?? newInvoice.paid_kobo,
  };
}

/**
 * Apply a pupil's available fee credits to an invoice (next-term carry-forward
 * and finance-triggered allocation). For each credit, the amount used is capped
 * at the invoice's outstanding balance. Double-spend is prevented with an
 * optimistic-concurrency guard: the credit's `remaining_amount_kobo` is only
 * decremented if it is unchanged since it was read. Each use is recorded as a
 * `fee_credit_allocations` row (the auditable ledger). Returns the total kobo
 * applied. No-op when no credit exists or the invoice is already settled.
 */
export async function applyAvailableCredits(
  sb: ReturnType<typeof svcClient>,
  opts: { schoolId: string; pupilId: string; invoiceId: string; invoiceTotalKobo: number },
): Promise<number> {
  const { data: inv } = await sb
    .from("invoices")
    .select("paid_kobo, total_kobo")
    .eq("id", opts.invoiceId)
    .maybeSingle();
  if (!inv) return 0;
  const total = inv.total_kobo ?? opts.invoiceTotalKobo;
  let outstanding = Math.max(0, total - (inv.paid_kobo ?? 0));
  if (outstanding <= 0) return 0;

  const { data: credits } = await sb
    .from("fee_credits")
    .select("id, used_amount_kobo, remaining_amount_kobo")
    .eq("pupil_id", opts.pupilId)
    .eq("school_id", opts.schoolId)
    .gt("remaining_amount_kobo", 0)
    .order("created_at", { ascending: true });
  if (!credits || credits.length === 0) return 0;

  let totalApplied = 0;
  for (const c of credits) {
    if (outstanding <= 0) break;
    const use = Math.min(c.remaining_amount_kobo, outstanding);
    const { data: upd, error } = await sb
      .from("fee_credits")
      .update({
        used_amount_kobo: c.used_amount_kobo + use,
        remaining_amount_kobo: c.remaining_amount_kobo - use,
      })
      .eq("id", c.id)
      .eq("remaining_amount_kobo", c.remaining_amount_kobo)
      .select("id")
      .maybeSingle();
    if (error || !upd) continue; // changed concurrently — skip this credit
    await sb.from("fee_credit_allocations").insert({
      fee_credit_id: c.id,
      school_id: opts.schoolId,
      pupil_id: opts.pupilId,
      invoice_id: opts.invoiceId,
      amount_kobo: use,
    });
    totalApplied += use;
    outstanding -= use;
  }

  if (totalApplied > 0) {
    const newPaid = (inv.paid_kobo ?? 0) + totalApplied;
    const newStatus = newPaid >= total ? "paid" : "part_paid";
    await sb.from("invoices").update({ paid_kobo: newPaid, status: newStatus }).eq("id", opts.invoiceId);
    // Audit the credit consumption (actor null — automatic carry-forward).
    await sb
      .from("audit_log")
      .insert({
        actor: null,
        school_id: opts.schoolId,
        action: "fee_credit_consumed",
        entity: "invoice",
        entity_id: opts.invoiceId,
        meta: { amount_kobo: totalApplied, pupil_id: opts.pupilId },
      })
      .then(() => undefined, () => undefined);
  }
  return totalApplied;
}

/**
 * Shared helper — creates a payments row and applies it to the invoice's
 * paid_kobo/status. The single write path for BOTH Paystack-confirmed
 * payments (webhook/verify) and manual payments recorded by finance staff,
 * so balances and payment history are identical however a payment arrived.
 * Callers handle reference uniqueness/idempotency.
 */
export async function applyFeePayment(
  sb: ReturnType<typeof svcClient>,
  params: {
    schoolId: string;
    invoiceId: string | null;
    pupilId: string | null;
    paidBy: string | null;
    amountKobo: number;
    channel: string;
    reference: string;
    paidAt: string;
  },
): Promise<{
  paymentId: string | null;
  invoice: { id: string; total_kobo: number; paid_kobo: number } | null;
  newPaidKobo: number | null;
  newStatus: string | null;
}> {
  const { data: payment } = await sb
    .from("payments")
    .insert({
      school_id: params.schoolId,
      invoice_id: params.invoiceId,
      pupil_id: params.pupilId,
      paid_by: params.paidBy,
      amount_kobo: params.amountKobo,
      channel: params.channel,
      reference: params.reference,
      status: "success",
      paid_at: params.paidAt,
    })
    .select("id")
    .single();

  if (!payment) return { paymentId: null, invoice: null, newPaidKobo: null, newStatus: null };
  if (!params.invoiceId)
    return { paymentId: payment.id, invoice: null, newPaidKobo: null, newStatus: null };

  const { data: invoice } = await sb
    .from("invoices")
    .select("id, total_kobo, paid_kobo")
    .eq("id", params.invoiceId)
    .single();

  if (!invoice) return { paymentId: payment.id, invoice: null, newPaidKobo: null, newStatus: null };

  // Credit-aware application: the invoice's paid_kobo is capped at its total.
  // Any overage becomes a reusable fee credit for the pupil (never lost, never
  // double-counted as revenue). The direct-manual path (recordManualPaymentServer)
  // blocks overpayment upstream, so this only creates credit for Paystack
  // overpayments — exactly the desired behaviour.
  const rawPaidKobo = (invoice.paid_kobo ?? 0) + params.amountKobo;
  const totalKobo = invoice.total_kobo;
  const newPaidKobo = Math.min(rawPaidKobo, totalKobo);
  const overageKobo = Math.max(0, rawPaidKobo - totalKobo);
  const newStatus = newPaidKobo >= totalKobo ? "paid" : "part_paid";
  await sb
    .from("invoices")
    .update({ paid_kobo: newPaidKobo, status: newStatus })
    .eq("id", params.invoiceId);

  if (overageKobo > 0 && params.pupilId) {
    await sb.from("fee_credits").insert({
      school_id: params.schoolId,
      pupil_id: params.pupilId,
      source_payment_id: payment.id,
      source_declaration_id: null,
      original_amount_kobo: overageKobo,
      used_amount_kobo: 0,
      remaining_amount_kobo: overageKobo,
    });
    // Best-effort audit (actor is nullable — Paystack has no user actor).
    await sb
      .from("audit_log")
      .insert({
        actor: params.paidBy ?? null,
        school_id: params.schoolId,
        action: "fee_credit_created",
        entity: "payment",
        entity_id: payment.id,
        meta: { amount_kobo: overageKobo, pupil_id: params.pupilId, source: params.channel },
      })
      .then(() => undefined, () => undefined);
  }

  await notifyReceipt(sb, params, payment.id, newPaidKobo, totalKobo);

  return {
    paymentId: payment.id,
    invoice: { id: invoice.id, total_kobo: totalKobo, paid_kobo: newPaidKobo },
    newPaidKobo,
    newStatus,
  };
}

/** Free in-app receipt notice to the parent, plus a paid SMS when the school turned that on. Never blocks a payment. */
async function notifyReceipt(
  sb: ReturnType<typeof svcClient>,
  params: { schoolId: string; pupilId: string | null; amountKobo: number },
  paymentId: string,
  paidKobo: number,
  totalKobo: number,
): Promise<void> {
  try {
    if (!params.pupilId) return;
    const { data: pupil } = await sb.from("pupils").select("first_name,last_name,parent_id").eq("id", params.pupilId).maybeSingle();
    if (!pupil?.parent_id) return;
    const name = [pupil.first_name, pupil.last_name].filter(Boolean).join(" ");
    const naira = (k: number) => `₦${Math.round(k / 100).toLocaleString("en-NG")}`;
    const balance = Math.max(0, totalKobo - paidKobo);
    const body = balance > 0 ? `${naira(params.amountKobo)} received for ${name}. Balance: ${naira(balance)}.` : `${naira(params.amountKobo)} received for ${name}. Fees fully paid, thank you.`;
    const { notifyUsers } = await import("./messaging.server");
    await notifyUsers({
      schoolId: params.schoolId,
      userIds: [pupil.parent_id],
      category: "payment_receipt",
      title: "Payment received",
      body,
      link: "/parent/school",
      pupilId: params.pupilId,
      dedupeKey: `receipt:${paymentId}`,
    });
    const { maybeSmsParent } = await import("./sms.server");
    await maybeSmsParent({
      schoolId: params.schoolId,
      parentUserId: pupil.parent_id,
      category: "payment_receipt",
      text: `Payment received: N${Math.round(params.amountKobo / 100).toLocaleString("en-NG")} for ${name}. ${balance > 0 ? `Balance N${Math.round(balance / 100).toLocaleString("en-NG")}.` : "Fees fully paid."} Thank you.`,
      pupilId: params.pupilId,
      onceKey: `receipt:${paymentId}`,
    });
  } catch (e) {
    console.error("[receipt] notify failed", e);
  }
}

export type InitFeePaymentInput = {
  pupilId: string;
  schoolId: string;
  amountNaira: number;
  email: string;
  childName: string;
  paidBy: string;
};

export type InitFeePaymentResult =
  { ok: true; authorizationUrl: string; reference: string } | { ok: false; error: string };

export const initializeFeePayment = createServerFn({ method: "POST" })
  .validator((input: InitFeePaymentInput) => input)
  .handler(async ({ data }): Promise<InitFeePaymentResult> => {
    const secret = process.env["PAYSTACK_SECRET_KEY"];
    if (!secret) return { ok: false, error: "Paystack is not configured." };

    // Only a signed-in parent or student of THIS pupil may start a payment.
    const caller = await requireAuth();
    if (!caller.ok) return { ok: false, error: "Please sign in to pay school fees." };
    const amt = Number(data.amountNaira);
    if (!Number.isFinite(amt) || amt < 100 || amt > 50_000_000) {
      return { ok: false, error: "Enter an amount between ₦100 and ₦50,000,000." };
    }
    data = { ...data, paidBy: caller.user.userId, email: data.email || caller.user.email };

    const sb = svcClient();

    // Fee payments are the school's own money, so parents can always pay,
    // even when the school's licence or management fee is overdue.

    // 1. Look up the pupil to get class_id and admission_no
    const { data: pupil, error: pupilErr } = await sb
      .from("pupils")
      .select("id, school_id, class_id, admission_no, parent_id, student_user_id")
      .eq("id", data.pupilId)
      .single();
    if (pupilErr || !pupil) return { ok: false, error: "Pupil not found." };
    if (pupil.parent_id !== caller.user.userId && pupil.student_user_id !== caller.user.userId) {
      return { ok: false, error: "You can only pay fees for your own child." };
    }

    // SAFETY: verify the pupil actually belongs to the school claimed in the
    // request. This prevents a client from passing School A's pupilId with
    // School B's schoolId, which would route the payment to the wrong
    // subaccount. Abort immediately on any mismatch.
    if (pupil.school_id !== data.schoolId) {
      return {
        ok: false,
        error: "Payment rejected: pupil does not belong to the specified school.",
      };
    }

    // 2. Find an existing invoice for this pupil, or create one
    const inv = await findOrCreateInvoice(sb, {
      schoolId: data.schoolId,
      pupilId: data.pupilId,
      classId: pupil.class_id,
      admissionNo: pupil.admission_no,
    });
    if (!inv.ok) return { ok: false, error: inv.error };
    const invoiceId = inv.invoiceId;

    // 3. Look up the school's Paystack subaccount code.
    // This query is scoped to data.schoolId, which we've already verified
    // matches the pupil's school_id above. There is no cached value — this
    // is a fresh DB lookup per request.
    const { data: school } = await sb
      .from("schools")
      .select("paystack_subaccount_code,paystack_mode")
      .eq("id", data.schoolId)
      .maybeSingle();
    const subaccountCode = school?.paystack_subaccount_code ?? null;
    if (subaccountCode && (school?.paystack_mode ?? "test") !== paystackMode()) {
      return {
        ok: false,
        error: "This school's payout account must be reconnected by the owner before fees can be paid online.",
      };
    }

    // SAFETY: block the payment if the school has no connected subaccount.
    // Without a subaccount, Paystack would settle to the platform-level
    // account — we must never let a fee payment go to the wrong destination.
    if (!subaccountCode) {
      return {
        ok: false,
        error:
          "This school has not connected a settlement bank account. The school owner must connect a Paystack subaccount before fee payments can be accepted.",
      };
    }

    // 4. Initialize the Paystack transaction
    const reference = generatePaystackReference("SPL-FEE");
    const amountKobo = nairaToKobo(data.amountNaira);

    const callbackUrl = paystackCallbackUrl("/parent/payment-callback");

    const res = await fetch(`${PAYSTACK_BASE}/transaction/initialize`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: data.email,
        amount: amountKobo,
        reference,
        callback_url: callbackUrl,
        // The school's account carries Paystack's fee, so the platform pays nothing
        // and the school receives the amount minus Paystack's charge.
        ...(subaccountCode ? { subaccount: subaccountCode, bearer: "subaccount" } : {}),
        metadata: {
          payment_type: "fees",
          pupil_id: data.pupilId,
          invoice_id: invoiceId,
          school_id: data.schoolId,
          paid_by: data.paidBy,
          custom_fields: [
            { display_name: "Student", variable_name: "student", value: data.childName },
            { display_name: "Payment Type", variable_name: "payment_type", value: "School Fees" },
          ],
        },
      }),
    });

    const json: any = await res.json();
    if (!json?.status || !json?.data?.authorization_url) {
      return { ok: false, error: json?.message ?? "Paystack initialization failed." };
    }

    return { ok: true, authorizationUrl: json.data.authorization_url, reference };
  });

/**
 * Shared helper — creates a payments row and updates the invoice's paid_kobo.
 * Called from both the webhook handler and the verify function. Idempotent:
 * if a payment with the same reference already exists, it does nothing.
 */
async function confirmFeePayment(sb: ReturnType<typeof svcClient>, eventData: any): Promise<void> {
  const meta = eventData.metadata ?? {};
  const reference = eventData.reference;
  const amountKobo = eventData.amount;
  const pupilId = meta.pupil_id;
  const invoiceId = meta.invoice_id;
  const schoolId = meta.school_id;
  const paidBy = meta.paid_by ?? null;

  // Idempotency: skip if already processed
  const { data: existing } = await sb
    .from("payments")
    .select("id")
    .eq("reference", reference)
    .maybeSingle();
  if (existing) return;

  // Safety: the money must have gone to THIS school's payout account.
  const paidTo = eventData.subaccount?.subaccount_code ?? null;
  if (schoolId) {
    const { data: sch } = await sb.from("schools").select("paystack_subaccount_code").eq("id", schoolId).maybeSingle();
    const expected = (sch as any)?.paystack_subaccount_code ?? null;
    if (paidTo && expected && paidTo !== expected) {
      await sb
        .from("audit_log")
        .insert({
          actor: null,
          school_id: schoolId,
          action: "paystack_payment_wrong_subaccount",
          entity: "payment",
          entity_id: null,
          meta: { reference, expected, paidTo },
        })
        .then(() => undefined, () => undefined);
      return;
    }
  }

  // Apply the payment through the shared write path (row + invoice update)
  const result = await applyFeePayment(sb, {
    schoolId,
    invoiceId,
    pupilId,
    paidBy,
    amountKobo,
    channel: "paystack",
    reference,
    paidAt: eventData.paid_at ?? new Date().toISOString(),
  });

  // Audit the verified Paystack payment (actor null — system/webhook event).
  await sb
    .from("audit_log")
    .insert({
      actor: null,
      school_id: schoolId,
      action: "paystack_payment_verified",
      entity: "payment",
      entity_id: result.paymentId,
      meta: { reference, amount_kobo: amountKobo, pupil_id: pupilId },
    })
    .then(() => undefined, () => undefined);

  if (result.invoice) {
    // Send WhatsApp payment confirmation (best-effort — never blocks the flow)
    try {
      const { data: schoolRow } = await sb
        .from("schools")
        .select("name")
        .eq("id", schoolId)
        .maybeSingle();
      const schoolName = schoolRow?.name ?? "Your school";
      const { data: pupilRow } = await sb
        .from("pupils")
        .select("first_name,last_name,parent_id")
        .eq("id", pupilId)
        .maybeSingle();
      const pupilName = pupilRow
        ? [pupilRow.first_name, pupilRow.last_name].filter(Boolean).join(" ")
        : "your child";

      const amountNaira = Math.ceil(amountKobo / 100);
      const balanceKobo = result.invoice.total_kobo - (result.newPaidKobo ?? 0);
      const balanceNaira = Math.ceil(balanceKobo / 100);

      let waMessage: string;
      if (result.newStatus === "paid") {
        waMessage = `✅ Payment Confirmation\n\n${schoolName}\n\nWe've received a payment of ₦${amountNaira.toLocaleString()} for ${pupilName}'s school fees. The fee has been fully paid. Thank you!\n\nReference: ${reference}`;
      } else {
        waMessage = `✅ Payment Received\n\n${schoolName}\n\nWe've received a payment of ₦${amountNaira.toLocaleString()} for ${pupilName}'s school fees. Remaining balance: ₦${balanceNaira.toLocaleString()}.\n\nReference: ${reference}`;
      }

      // Look up parent's phone number
      if (pupilRow?.parent_id) {
        const { data: parentRow } = await sb
          .from("profiles")
          .select("phone")
          .eq("id", pupilRow.parent_id)
          .maybeSingle();
        if (parentRow?.phone) {
          await sendWhatsAppMessage(sb, schoolId, parentRow.phone, waMessage);
        }
      }
    } catch {
      // WhatsApp failure should never block payment confirmation
    }
  }
}

/**
 * Idempotently record a successful subscription payment and reactivate the
 * school's subscription. Skips entirely if a payment with this reference
 * already exists — so duplicate webhooks / double-verifies never double-credit.
 */
async function confirmSubscriptionPayment(
  sb: ReturnType<typeof svcClient>,
  eventData: any,
): Promise<void> {
  const meta = eventData.metadata ?? {};
  const reference = eventData.reference;
  const schoolId = meta.school_id;
  const plan = meta.plan;
  const amountKobo = eventData.amount ?? 0;

  // Idempotency: skip if already processed
  const { data: existing } = await sb
    .from("payments")
    .select("id")
    .eq("reference", reference)
    .maybeSingle();
  if (existing) return;

  const now = new Date();
  const kind = (meta.billing_kind ?? "licence") as BillingKind;

  // 1. Record the payment FIRST. `payments.reference` has a unique index, so a
  //    duplicate webhook / double-verify cannot get past this point and can
  //    never extend the support year twice. Try with payment_type
  //    (post-migration); fall back without it (pre-migration).
  const paymentRow: Record<string, unknown> = {
    school_id: schoolId,
    amount_kobo: amountKobo,
    channel: "paystack",
    reference,
    status: "success",
    paid_at: eventData.paid_at ?? now.toISOString(),
  };
  let recorded = false;
  const withType = await sb
    .from("payments")
    .insert({ ...paymentRow, payment_type: "subscription" });
  if (!withType.error) recorded = true;
  if (!recorded) {
    const withoutType = await sb.from("payments").insert(paymentRow);
    recorded = !withoutType.error;
  }
  if (!recorded) return; // already processed by a concurrent call

  // 2. Apply the licence / management-fee / upgrade rules
  //    (see licence-billing.server.ts).
  const applied = await applyBillingPayment(sb, {
    schoolId,
    kind,
    plan,
    amountKobo,
    reference,
  });
  if (!applied.ok) {
    console.error("confirmSubscriptionPayment: applyBillingPayment failed:", applied.error);
    // Undo the payment row so the next verify/webhook retry can try again.
    await sb.from("payments").delete().eq("reference", reference);
    return;
  }

  // Mirror plan onto the school record.
  await sb.from("schools").update({ plan, status: "approved" }).eq("id", schoolId);
}


/* ------------------------------------------------------------------ */
/* Premium AI (yearly add-on, paid by the owner to the platform)       */
/* ------------------------------------------------------------------ */

export const initializeAiPremiumPayment = createServerFn({ method: "POST" })
  .validator((input: { email: string; callbackPath?: string }) => input)
  .handler(async ({ data }): Promise<InitPaymentResult> => {
    const secret = process.env["PAYSTACK_SECRET_KEY"];
    if (!secret) return { ok: false, error: "Paystack is not configured." };
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    if (auth.user.role !== "owner" || !auth.user.schoolId) {
      return { ok: false, error: "Only the school owner can buy Premium AI." };
    }
    const schoolId = auth.user.schoolId;
    const reference = generatePaystackReference("SPL-AI");
    const amountKobo = nairaToKobo(AI_PREMIUM_YEARLY);
    const res = await fetch(`${PAYSTACK_BASE}/transaction/initialize`, {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        email: data.email || auth.user.email,
        amount: amountKobo,
        reference,
        callback_url: paystackCallbackUrl(
          data.callbackPath === "/dashboard/owner/subscription-payment"
            ? "/dashboard/owner/subscription-payment"
            : "/dashboard/owner/settings?ai=paid",
        ),
        metadata: {
          payment_type: "ai_premium",
          school_id: schoolId,
          amount_kobo: amountKobo,
          custom_fields: [
            { display_name: "Payment", variable_name: "payment", value: "Premium AI (1 year)" },
          ],
        },
      }),
    });
    const json: any = await res.json();
    if (!json?.status || !json?.data?.authorization_url) {
      return { ok: false, error: json?.message ?? "Paystack initialization failed." };
    }
    return { ok: true, authorizationUrl: json.data.authorization_url, reference };
  });

/** Idempotent: the unique payments.reference stops a double credit. */
async function confirmAiPremiumPayment(sb: ReturnType<typeof svcClient>, eventData: any): Promise<void> {
  const meta = eventData.metadata ?? {};
  const schoolId = meta.school_id;
  const reference = eventData.reference;
  const amountKobo = eventData.amount ?? 0;
  if (!schoolId || !reference || eventData.status !== "success") return;
  if (amountKobo < nairaToKobo(AI_PREMIUM_YEARLY)) return;

  const { data: existing } = await sb.from("payments").select("id").eq("reference", reference).maybeSingle();
  if (existing) return;
  const row: Record<string, unknown> = {
    school_id: schoolId,
    amount_kobo: amountKobo,
    channel: "paystack",
    reference,
    status: "success",
    paid_at: eventData.paid_at ?? new Date().toISOString(),
  };
  const withType = await sb.from("payments").insert({ ...row, payment_type: "ai_premium" });
  if (withType.error) {
    const plain = await sb.from("payments").insert(row);
    if (plain.error) return;
  }
  const { data: s } = await sb.from("schools").select("ai_premium_until,ai_plan").eq("id", schoolId).maybeSingle();
  const cur = (s as any)?.ai_premium_until ? new Date((s as any).ai_premium_until).getTime() : 0;
  const base = Math.max(Date.now(), cur);
  const until = new Date(base + 365 * 86400000).toISOString();
  const { error } = await sb.from("schools").update({ ai_plan: "premium", ai_premium_until: until }).eq("id", schoolId);
  if (error) await sb.from("payments").delete().eq("reference", reference); // let a retry run
}

/* ------------------------------------------------------------------ */
/* Message credits (SMS wallet top-up, paid by owner/principal)        */
/* ------------------------------------------------------------------ */

export const initializeCreditPurchaseServer = createServerFn({ method: "POST" })
  .validator((input: { credits: number; callbackPath?: string }) => input)
  .handler(async ({ data }): Promise<InitPaymentResult> => {
    const secret = process.env["PAYSTACK_SECRET_KEY"];
    if (!secret) return { ok: false, error: "Paystack is not configured." };
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    if (!["owner", "principal"].includes(auth.user.role) || !auth.user.schoolId) {
      return { ok: false, error: "Only the owner or principal can buy message credits." };
    }
    const pricing = await getMessagingPricing();
    const credits = Math.floor(Number(data.credits));
    if (!Number.isFinite(credits) || credits < pricing.minRechargeCredits) {
      return { ok: false, error: `The smallest top-up is ${pricing.minRechargeCredits} credits.` };
    }
    if (credits > 50000) return { ok: false, error: "That is more than one top-up allows. Choose 50,000 credits or fewer." };
    const amountKobo = Math.round(credits * pricing.nairaPerCredit * 100);
    const reference = generatePaystackReference("SPL-CR");
    const res = await fetch(`${PAYSTACK_BASE}/transaction/initialize`, {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        email: auth.user.email,
        amount: amountKobo,
        reference,
        callback_url: paystackCallbackUrl(
          data.callbackPath === "/dashboard/owner/messages" ? "/dashboard/owner/messages" : "/principal/messages",
        ),
        metadata: {
          payment_type: "sms_credits",
          school_id: auth.user.schoolId,
          credits,
          amount_kobo: amountKobo,
          custom_fields: [{ display_name: "Payment", variable_name: "payment", value: `${credits} message credits` }],
        },
      }),
    });
    const json: any = await res.json();
    if (!json?.status || !json?.data?.authorization_url) {
      return { ok: false, error: json?.message ?? "Paystack initialization failed." };
    }
    return { ok: true, authorizationUrl: json.data.authorization_url, reference };
  });

/** Idempotent: the wallet ledger's unique key stops a double credit (webhook + callback both run this). */
async function confirmCreditPurchase(sb: ReturnType<typeof svcClient>, eventData: any): Promise<void> {
  const meta = eventData.metadata ?? {};
  const schoolId = meta.school_id;
  const reference = eventData.reference;
  if (!schoolId || !reference || eventData.status !== "success") return;
  const credits = Math.floor(Number(meta.credits));
  if (!Number.isFinite(credits) || credits <= 0) return;
  const pricing = await getMessagingPricing();
  const owedKobo = Math.round(credits * pricing.nairaPerCredit * 100);
  // Paystack's own record of what was paid must cover the credits claimed.
  if ((eventData.amount ?? 0) < owedKobo) {
    console.error("[credits] underpayment", reference, eventData.amount, owedKobo);
    return;
  }
  await sb.rpc("wallet_apply", {
    p_school: schoolId,
    p_op: "purchase",
    p_credits: credits,
    p_key: `topup:${reference}`,
    p_ref: reference,
    p_meta: { amount_kobo: eventData.amount },
  });
}

export const verifyFeePayment = createServerFn({ method: "POST" })
  .validator((input: string) => input)
  .handler(async ({ data }): Promise<VerifyResult> => {
    const secret = process.env["PAYSTACK_SECRET_KEY"];
    if (!secret) return { ok: false, error: "Paystack is not configured." };
    if (!data) return { ok: false, error: "Missing payment reference." };

    try {
      const res = await fetch(`${PAYSTACK_BASE}/transaction/verify/${encodeURIComponent(data)}`, {
        headers: { Authorization: `Bearer ${secret}` },
      });
      const json: any = await res.json();
      if (!json?.status) return { ok: false, error: json?.message ?? "Verification failed." };

      const result: any = json.data ?? {};
      const paid = result.status === "success";
      const meta = result.metadata ?? {};

      if (paid && meta.payment_type === "fees") {
        const sb = svcClient();
        await confirmFeePayment(sb, result);
      } else if (paid && meta.payment_type === "sms_credits") {
        await confirmCreditPurchase(svcClient(), result);
      }

      return { ok: true, status: result.status ?? "unknown", reference: data };
    } catch (err: any) {
      console.error("verifyFeePayment error:", err?.message ?? err);
      return { ok: false, error: err?.message ?? "Verification failed unexpectedly." };
    }
  });

/**
 * Webhook handler — called by Paystack on payment events. Mounted as a raw
 * route so the body is JSON, not a server function payload.
 */
export async function handlePaystackWebhook(req: Request): Promise<Response> {
  const secret = process.env["PAYSTACK_SECRET_KEY"];
  if (!secret) return new Response("not configured", { status: 503 });

  const signature = req.headers.get("x-paystack-signature") ?? "";
  const body = await req.text();

  // Verify the signature with HMAC SHA512 of the raw body.
  const { createHmac } = await import("node:crypto");
  const hash = createHmac("sha512", secret).update(body).digest("hex");
  if (hash !== signature) return new Response("invalid signature", { status: 401 });

  let event: any;
  try {
    event = JSON.parse(body);
  } catch {
    return new Response("bad json", { status: 400 });
  }

  if (event?.event === "charge.success") {
    const eventData: any = event.data ?? {};
    const meta = eventData.metadata ?? {};

    if (meta.payment_type === "ai_premium") {
      await confirmAiPremiumPayment(svcClient(), eventData);
    } else if (meta.payment_type === "sms_credits") {
      await confirmCreditPurchase(svcClient(), eventData);
    } else if (meta.payment_type === "fees") {
      // Fee payment — create payments row, update invoice paid_kobo
      const sb = svcClient();
      await confirmFeePayment(sb, eventData);
    } else if (meta.school_id && meta.plan) {
      // Subscription payment — idempotently record + reactivate
      const sb = svcClient();
      await confirmSubscriptionPayment(sb, eventData);
    }
  }

  return new Response(JSON.stringify({ received: true }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}
