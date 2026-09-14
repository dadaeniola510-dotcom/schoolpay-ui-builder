/**
 * Flexible payment methods + finance approval + fee credits — server functions.
 *
 * All writes happen here on the server (service-role key). The browser never
 * supplies amounts, approval status, pupil/parent identity, or credit values —
 * every value is re-derived and authorised server-side.
 *
 *   submitPaymentDeclarationServer      parent  — declare an off-platform payment (pending)
 *   getSchoolPaymentMethodsForParent    parent  — read the school's payment method config
 *   approvePaymentDeclarationServer     finance — approve a declaration → ledger + credit
 *   rejectPaymentDeclarationServer     finance — reject a declaration
 *   requestClarificationDeclaration     finance — mark needs_clarification
 *   getSchoolPaymentSettingsServer      owner   — read accept_paystack + bank details
 *   saveSchoolPaymentSettingsServer     owner   — update accept_paystack + bank details
 *
 * The approval path uses its OWN credit-aware apply (it does NOT call the
 * existing applyFeePayment) so the Paystack / direct-manual write paths and
 * their idempotency are left untouched.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireAuth, requireFeeManager } from "./auth-guard.server";
import { findOrCreateInvoice, applyAvailableCredits } from "./paystack.server";

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

function rawRole(role: string): string {
  return role === "finance_staff" ? "finance" : role;
}

async function requireOwner(schoolId: string) {
  const auth = await requireAuth();
  if (!auth.ok) return auth;
  if (!auth.user.schoolId || auth.user.schoolId !== schoolId) {
    return { ok: false as const, error: "You do not have access to this school." };
  }
  if (rawRole(auth.user.role) !== "owner") {
    return { ok: false as const, error: "Only the school owner can change payment settings." };
  }
  return auth;
}

function normalizeMethod(m: string): string {
  const v = (m ?? "").trim().toLowerCase().replace(/\s+/g, "_");
  if (["cash", "bank_transfer", "transfer", "bank", "cheque", "pos", "ussd"].includes(v)) {
    return v === "transfer" ? "bank_transfer" : v === "bank" ? "bank_transfer" : v;
  }
  return "other";
}

/* ------------------------------------------------------------------ */
/* Parent: declare an off-platform payment                             */
/* ------------------------------------------------------------------ */

export type SubmitDeclarationInput = {
  pupilId: string;
  amountNaira: number;
  paymentDate: string; // yyyy-mm-dd
  method: string;
  reference?: string | null;
  note?: string | null;
  proofUrl?: string | null;
};

export type SubmitDeclarationResult =
  | { ok: true; declarationId: string }
  | { ok: false; error: string };

export const submitPaymentDeclarationServer = createServerFn({ method: "POST" })
  .validator((input: SubmitDeclarationInput) => input)
  .handler(async ({ data }): Promise<SubmitDeclarationResult> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };

    const amountKobo = Math.round((Number(data.amountNaira) || 0) * 100);
    if (!Number.isInteger(amountKobo) || amountKobo <= 0) {
      return { ok: false, error: "Enter an amount greater than zero." };
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.paymentDate)) {
      return { ok: false, error: "Enter the date you made the payment." };
    }
    const method = normalizeMethod(data.method);
    if (!method) return { ok: false, error: "Select a payment method." };

    const sb = svcClient();

    // Authorise: the pupil must belong to this parent. Never trust a client
    // pupilId — re-derive ownership from the authenticated user.
    const { data: pupil } = await sb
      .from("pupils")
      .select("id, school_id, parent_id")
      .eq("id", data.pupilId)
      .maybeSingle();
    if (!pupil) return { ok: false, error: "Student not found." };
    if (pupil.parent_id !== auth.user.userId) {
      return { ok: false, error: "You can only declare payments for your own children." };
    }
    const schoolId = pupil.school_id;

    const reference = (data.reference ?? "").trim() || null;

    // Idempotency: a (school, reference) pair must be unique when provided, so
    // the same transfer reference cannot be declared twice.
    if (reference) {
      const { data: dupe } = await sb
        .from("payment_declarations")
        .select("id, status")
        .eq("school_id", schoolId)
        .eq("reference", reference)
        .maybeSingle();
      if (dupe) {
        return {
          ok: false,
          error:
            dupe.status === "pending"
              ? "A payment with that reference is already awaiting approval."
              : "A payment with that reference has already been submitted.",
        };
      }
    }

    const { data: row, error } = await sb
      .from("payment_declarations")
      .insert({
        school_id: schoolId,
        pupil_id: pupil.id,
        declared_by: auth.user.userId,
        amount_kobo: amountKobo,
        payment_date: data.paymentDate,
        method,
        reference,
        note: (data.note ?? "").trim() || null,
        proof_url: (data.proofUrl ?? "").trim() || null,
        status: "pending",
      })
      .select("id")
      .single();
    if (error || !row) return { ok: false, error: error?.message ?? "Could not submit payment." };

    await sb.from("audit_log").insert({
      actor: auth.user.userId,
      school_id: schoolId,
      action: "payment_submitted",
      entity: "payment_declaration",
      entity_id: row.id,
      meta: { amount_kobo: amountKobo, method, reference, pupil_id: pupil.id },
    });

    return { ok: true, declarationId: row.id };
  });

/* ------------------------------------------------------------------ */
/* Parent: read the school's configured payment methods                 */
/* ------------------------------------------------------------------ */

export type SchoolPaymentMethods = {
  acceptPaystack: boolean;
  paystackConnected: boolean;
  accountName: string | null;
  accountNumber: string | null;
  bankName: string | null;
  paymentInstructions: string | null;
};

export const getSchoolPaymentMethodsForParentServer = createServerFn({ method: "POST" })
  .validator((input: { pupilId: string }) => input)
  .handler(
    async ({ data }): Promise<{ ok: true; methods: SchoolPaymentMethods } | { ok: false; error: string }> => {
      const auth = await requireAuth();
      if (!auth.ok) return { ok: false, error: auth.error };
      const sb = svcClient();
      const { data: pupil } = await sb
        .from("pupils")
        .select("school_id, parent_id")
        .eq("id", data.pupilId)
        .maybeSingle();
      if (!pupil) return { ok: false, error: "Student not found." };
      if (pupil.parent_id !== auth.user.userId) {
        return { ok: false, error: "You can only view payment methods for your own children." };
      }
      const { data: school, error } = await sb
        .from("schools")
        .select(
          "accept_paystack, paystack_connected, account_name, account_number, settlement_bank, payment_instructions",
        )
        .eq("id", pupil.school_id)
        .maybeSingle();
      if (error && /column.*does not exist|Could not find/i.test(error.message)) {
        return {
          ok: true,
          methods: {
            acceptPaystack: true,
            paystackConnected: false,
            accountName: null,
            accountNumber: null,
            bankName: null,
            paymentInstructions: null,
          },
        };
      }
      if (error || !school) return { ok: false, error: error?.message ?? "School not found." };
      return {
        ok: true,
        methods: {
          acceptPaystack: school.accept_paystack ?? true,
          paystackConnected: !!school.paystack_connected,
          accountName: school.account_name ?? null,
          accountNumber: school.account_number ?? null,
          bankName: school.settlement_bank ?? null,
          paymentInstructions: school.payment_instructions ?? null,
        },
      };
    },
  );

/* ------------------------------------------------------------------ */
/* Finance: approve / reject / request clarification                   */
/* ------------------------------------------------------------------ */

async function loadDeclarationForSchool(sb: ReturnType<typeof svcClient>, schoolId: string, declarationId: string) {
  const { data, error } = await sb
    .from("payment_declarations")
    .select("*")
    .eq("id", declarationId)
    .eq("school_id", schoolId)
    .maybeSingle();
  if (error) return { ok: false as const, error: error.message };
  if (!data) return { ok: false as const, error: "Payment declaration not found." };
  return { ok: true as const, declaration: data as any };
}

export type ApproveResult =
  | { ok: true; paymentId: string; appliedKobo: number; creditKobo: number }
  | { ok: false; error: string };

export const approvePaymentDeclarationServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string; declarationId: string }) => input)
  .handler(async ({ data }): Promise<ApproveResult> => {
    const auth = await requireFeeManager(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();

    const loaded = await loadDeclarationForSchool(sb, data.schoolId, data.declarationId);
    if (!loaded.ok) return { ok: false, error: loaded.error };
    const decl = loaded.declaration;
    if (decl.status === "approved") return { ok: false, error: "This payment is already approved." };
    if (decl.status === "rejected") return { ok: false, error: "This payment was rejected." };

    // Resolve the pupil (must belong to this school — re-derived server-side).
    const { data: pupil } = await sb
      .from("pupils")
      .select("id, class_id, admission_no, school_id")
      .eq("id", decl.pupil_id)
      .eq("school_id", data.schoolId)
      .maybeSingle();
    if (!pupil) return { ok: false, error: "Student not found in this school." };

    // Find or create the fee invoice (shared helper — also runs carry-forward
    // of any existing credit when a new invoice is created).
    const inv = await findOrCreateInvoice(sb, {
      schoolId: data.schoolId,
      pupilId: pupil.id,
      classId: pupil.class_id,
      admissionNo: pupil.admission_no,
    });
    if (!inv.ok) return { ok: false, error: inv.error };

    const outstandingKobo = Math.max(0, inv.totalKobo - inv.paidKobo);
    const amountKobo = decl.amount_kobo;
    const appliedKobo = Math.min(amountKobo, outstandingKobo);
    const creditKobo = Math.max(0, amountKobo - outstandingKobo);

    // 1. Create the immutable payment ledger row (full declared amount).
    const reference = decl.reference ?? `MNL-${decl.id.slice(0, 8)}`;
    const { data: existing } = await sb
      .from("payments")
      .select("id")
      .eq("reference", reference)
      .maybeSingle();
    if (existing) return { ok: false, error: "A payment with that reference already exists." };

    const { data: payment, error: payErr } = await sb
      .from("payments")
      .insert({
        school_id: data.schoolId,
        invoice_id: inv.invoiceId,
        pupil_id: pupil.id,
        paid_by: decl.declared_by,
        amount_kobo: amountKobo,
        channel: decl.method,
        reference,
        status: "success",
        payment_type: "fees",
        paid_at: `${decl.payment_date}T12:00:00.000Z`,
      })
      .select("id")
      .single();
    if (payErr || !payment) return { ok: false, error: payErr?.message ?? "Could not record the payment." };
    const paymentId = payment.id;

    // 2. Apply to the invoice (capped at outstanding — never over-credit the
    //    invoice's paid_kobo past its total).
    const newPaidKobo = inv.paidKobo + appliedKobo;
    const newStatus = newPaidKobo >= inv.totalKobo ? "paid" : "part_paid";
    await sb
      .from("invoices")
      .update({ paid_kobo: newPaidKobo, status: newStatus })
      .eq("id", inv.invoiceId);

    // 3. Overpayment → reusable fee credit (never lost, never double-counted).
    if (creditKobo > 0) {
      await sb.from("fee_credits").insert({
        school_id: data.schoolId,
        pupil_id: pupil.id,
        source_payment_id: paymentId,
        source_declaration_id: decl.id,
        original_amount_kobo: creditKobo,
        used_amount_kobo: 0,
        remaining_amount_kobo: creditKobo,
      });
    }

    // 4. Mark the declaration approved.
    await sb
      .from("payment_declarations")
      .update({
        status: "approved",
        approved_payment_id: paymentId,
        reviewed_by: auth.user.userId,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", decl.id);

    // 5. Audit.
    await sb.from("audit_log").insert({
      actor: auth.user.userId,
      school_id: data.schoolId,
      action: "payment_approved",
      entity: "payment_declaration",
      entity_id: decl.id,
      meta: {
        payment_id: paymentId,
        amount_kobo: amountKobo,
        applied_kobo: appliedKobo,
        credit_kobo: creditKobo,
        pupil_id: pupil.id,
      },
    });

    return { ok: true, paymentId, appliedKobo, creditKobo };
  });

export const rejectPaymentDeclarationServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string; declarationId: string; note?: string | null }) => input)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireFeeManager(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();
    const loaded = await loadDeclarationForSchool(sb, data.schoolId, data.declarationId);
    if (!loaded.ok) return { ok: false, error: loaded.error };
    if (loaded.declaration.status === "approved") return { ok: false, error: "Cannot reject an approved payment." };
    await sb
      .from("payment_declarations")
      .update({
        status: "rejected",
        review_note: (data.note ?? "").trim() || null,
        reviewed_by: auth.user.userId,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", data.declarationId);
    await sb.from("audit_log").insert({
      actor: auth.user.userId,
      school_id: data.schoolId,
      action: "payment_rejected",
      entity: "payment_declaration",
      entity_id: data.declarationId,
      meta: { note: (data.note ?? "").trim() || null },
    });
    return { ok: true };
  });

export const requestClarificationDeclarationServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string; declarationId: string; note?: string | null }) => input)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireFeeManager(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();
    const loaded = await loadDeclarationForSchool(sb, data.schoolId, data.declarationId);
    if (!loaded.ok) return { ok: false, error: loaded.error };
    if (loaded.declaration.status === "approved") return { ok: false, error: "This payment is already approved." };
    await sb
      .from("payment_declarations")
      .update({
        status: "needs_clarification",
        review_note: (data.note ?? "").trim() || null,
        reviewed_by: auth.user.userId,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", data.declarationId);
    await sb.from("audit_log").insert({
      actor: auth.user.userId,
      school_id: data.schoolId,
      action: "payment_clarification_requested",
      entity: "payment_declaration",
      entity_id: data.declarationId,
      meta: { note: (data.note ?? "").trim() || null },
    });
    return { ok: true };
  });

/* ------------------------------------------------------------------ */
/* Owner: payment settings                                             */
/* ------------------------------------------------------------------ */

export type SchoolPaymentSettings = {
  acceptPaystack: boolean;
  paystackConnected: boolean;
  accountName: string | null;
  accountNumber: string | null; // masked
  bankName: string | null;
  paymentInstructions: string | null;
};

export const getSchoolPaymentSettingsServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string }) => input)
  .handler(
    async ({ data }): Promise<{ ok: true; settings: SchoolPaymentSettings } | { ok: false; error: string }> => {
      const auth = await requireAuth();
      if (!auth.ok) return { ok: false, error: auth.error };
      if (!auth.user.schoolId || auth.user.schoolId !== data.schoolId) {
        return { ok: false, error: "You do not have access to this school." };
      }
      if (!["owner", "principal", "finance"].includes(rawRole(auth.user.role))) {
        return { ok: false, error: "You are not authorised to view payment settings." };
      }
      const sb = svcClient();
      const { data: school, error } = await sb
        .from("schools")
        .select(
          "accept_paystack, paystack_connected, account_name, account_number, settlement_bank, payment_instructions",
        )
        .eq("id", data.schoolId)
        .maybeSingle();
      if (error && /column.*does not exist|Could not find/i.test(error.message)) {
        return {
          ok: true,
          settings: {
            acceptPaystack: true,
            paystackConnected: false,
            accountName: null,
            accountNumber: null,
            bankName: null,
            paymentInstructions: null,
          },
        };
      }
      if (error || !school) return { ok: false, error: error?.message ?? "School not found." };
      const masked = school.account_number
        ? String(school.account_number).replace(/.(?=.{4})/g, "•")
        : null;
      return {
        ok: true,
        settings: {
          acceptPaystack: school.accept_paystack ?? true,
          paystackConnected: !!school.paystack_connected,
          accountName: school.account_name ?? null,
          accountNumber: masked,
          bankName: school.settlement_bank ?? null,
          paymentInstructions: school.payment_instructions ?? null,
        },
      };
    },
  );

export type SavePaymentSettingsInput = {
  schoolId: string;
  acceptPaystack: boolean;
  bankName?: string | null;
  accountName?: string | null;
  accountNumber?: string | null;
  paymentInstructions?: string | null;
};

export const saveSchoolPaymentSettingsServer = createServerFn({ method: "POST" })
  .validator((input: SavePaymentSettingsInput) => input)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireOwner(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();

    const accountNumber = (data.accountNumber ?? "").replace(/\D/g, "") || null;
    if (accountNumber && accountNumber.length !== 10) {
      return { ok: false, error: "Account number must be 10 digits." };
    }

    const { error } = await sb
      .from("schools")
      .update({
        accept_paystack: data.acceptPaystack,
        settlement_bank: (data.bankName ?? "").trim() || null,
        account_name: (data.accountName ?? "").trim() || null,
        account_number: accountNumber,
        payment_instructions: (data.paymentInstructions ?? "").trim() || null,
      })
      .eq("id", data.schoolId);
    if (error) return { ok: false, error: error.message };

    await sb.from("audit_log").insert({
      actor: auth.user.userId,
      school_id: data.schoolId,
      action: "payment_setting_changed",
      entity: "school",
      entity_id: data.schoolId,
      meta: { accept_paystack: data.acceptPaystack },
    });

    return { ok: true };
  });

/* ------------------------------------------------------------------ */
/* Finance: reverse an approved payment                                */
/* ------------------------------------------------------------------ */

export type ReverseResult =
  | { ok: true; flagged: boolean; appliedReversedKobo: number; creditReversedKobo: number }
  | { ok: false; error: string };

/**
 * Reverse an approved payment. NEVER deletes the payment — records a
 * `payment_reversals` ledger entry, rolls back the invoice application (capped
 * at the current paid_kobo so balances never go negative), and reclaims the
 * unconsumed fee credit. If the payment's credit was already consumed, the
 * reversal is FLAGGED for finance review instead of being applied
 * destructively. Server-authoritative: re-derives school ownership, amounts,
 * and credit state; the client only supplies a reason.
 */
export const reversePaymentServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string; paymentId: string; reason: string }) => input)
  .handler(async ({ data }): Promise<ReverseResult> => {
    const auth = await requireFeeManager(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };
    const reason = (data.reason ?? "").trim();
    if (!reason) return { ok: false, error: "Provide a reason for the reversal." };
    const sb = svcClient();

    // 1. Load the payment (school-scoped — re-derived, never trusted from client).
    const { data: payment, error: payErr } = await sb
      .from("payments")
      .select("id, school_id, pupil_id, invoice_id, amount_kobo, status")
      .eq("id", data.paymentId)
      .eq("school_id", data.schoolId)
      .maybeSingle();
    if (payErr || !payment) return { ok: false, error: "Payment not found in this school." };
    if (payment.status !== "success") return { ok: false, error: "Only successful payments can be reversed." };

    // 2. Already reversed?
    const { data: existingRev } = await sb
      .from("payment_reversals")
      .select("id")
      .eq("payment_id", payment.id)
      .maybeSingle();
    if (existingRev) return { ok: false, error: "This payment has already been reversed." };

    // 3. Fee credit created by this payment (if any).
    const { data: credit } = await sb
      .from("fee_credits")
      .select("id, original_amount_kobo, used_amount_kobo, remaining_amount_kobo")
      .eq("source_payment_id", payment.id)
      .maybeSingle();
    const creditOriginal = credit ? Number(credit.original_amount_kobo) : 0;
    const creditUsed = credit ? Number(credit.used_amount_kobo) : 0;

    // 4. Credit already consumed → FLAG for review (do not auto-modify).
    if (creditUsed > 0) {
      await sb.from("payment_reversals").insert({
        payment_id: payment.id,
        school_id: data.schoolId,
        pupil_id: payment.pupil_id,
        reason,
        reversed_by: auth.user.userId,
        applied_reversed_kobo: 0,
        credit_reversed_kobo: 0,
        flagged: true,
        review_note: "Fee credit from this payment was already consumed; manual review required.",
      });
      await sb.from("audit_log").insert({
        actor: auth.user.userId,
        school_id: data.schoolId,
        action: "payment_reversal_flagged",
        entity: "payment",
        entity_id: payment.id,
        meta: { reason, credit_used_kobo: creditUsed },
      });
      return { ok: true, flagged: true, appliedReversedKobo: 0, creditReversedKobo: 0 };
    }

    // 5. Reverse the invoice application (capped — never negative).
    const appliedToInvoice = Math.max(0, Number(payment.amount_kobo) - creditOriginal);
    if (payment.invoice_id) {
      const { data: inv } = await sb
        .from("invoices")
        .select("id, paid_kobo, total_kobo")
        .eq("id", payment.invoice_id)
        .maybeSingle();
      if (inv) {
        const newPaid = Math.max(0, Number(inv.paid_kobo ?? 0) - appliedToInvoice);
        const newStatus =
          newPaid <= 0 ? "unpaid" : newPaid >= Number(inv.total_kobo ?? 0) ? "paid" : "part_paid";
        await sb.from("invoices").update({ paid_kobo: newPaid, status: newStatus }).eq("id", inv.id);
      }
    }

    // 6. Reclaim the unconsumed credit (remaining → 0, used → original; check holds).
    if (credit) {
      await sb
        .from("fee_credits")
        .update({ used_amount_kobo: creditOriginal, remaining_amount_kobo: 0 })
        .eq("id", credit.id);
      await sb.from("audit_log").insert({
        actor: auth.user.userId,
        school_id: data.schoolId,
        action: "fee_credit_reversed",
        entity: "fee_credit",
        entity_id: credit.id,
        meta: { amount_kobo: creditOriginal, payment_id: payment.id },
      });
    }

    // 7. Record the reversal ledger entry (original payment preserved).
    await sb.from("payment_reversals").insert({
      payment_id: payment.id,
      school_id: data.schoolId,
      pupil_id: payment.pupil_id,
      reason,
      reversed_by: auth.user.userId,
      applied_reversed_kobo: appliedToInvoice,
      credit_reversed_kobo: creditOriginal,
      flagged: false,
    });
    await sb.from("audit_log").insert({
      actor: auth.user.userId,
      school_id: data.schoolId,
      action: "payment_reversed",
      entity: "payment",
      entity_id: payment.id,
      meta: { reason, applied_reversed_kobo: appliedToInvoice, credit_reversed_kobo: creditOriginal },
    });

    return { ok: true, flagged: false, appliedReversedKobo: appliedToInvoice, creditReversedKobo: creditOriginal };
  });

/* ------------------------------------------------------------------ */
/* Finance: allocate a sitting fee credit toward an invoice           */
/* ------------------------------------------------------------------ */

export type AllocateCreditInput = {
  feeCreditId: string;
  invoiceId: string;
  amountKobo: number;
};

export type AllocateCreditResult =
  | { ok: true; appliedKobo: number; newRemainingKobo: number; allocationId: string }
  | { ok: false; error: string };

/**
 * Apply an existing fee credit (full or partial) toward a specific invoice.
 * Server-authoritative: re-derives the credit's school + pupil and the
 * invoice's outstanding balance; the client only picks which credit, which
 * invoice, and how much. The applied amount is capped at the invoice's
 * outstanding balance (never overpays the invoice — any leftover stays on the
 * credit), the same rule the automatic carry-forward in paystack.server.ts
 * applyAvailableCredits uses. The invoice's paid_kobo / status update reuses
 * that same unpaid / part_paid / paid formula — no separate status logic.
 */
export const allocateFeeCreditServer = createServerFn({ method: "POST" })
  .validator((input: AllocateCreditInput) => input)
  .handler(async ({ data }): Promise<AllocateCreditResult> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();

    const amountKobo = Math.round(Number(data.amountKobo) || 0);
    if (!Number.isInteger(amountKobo) || amountKobo <= 0) {
      return { ok: false, error: "Enter an amount greater than zero." };
    }

    // 1. Load the credit (re-derive school + pupil — never trust the client).
    const { data: credit, error: credErr } = await sb
      .from("fee_credits")
      .select("id, school_id, pupil_id, original_amount_kobo, used_amount_kobo, remaining_amount_kobo")
      .eq("id", data.feeCreditId)
      .maybeSingle();
    if (credErr || !credit) return { ok: false, error: "Fee credit not found." };
    const schoolId = credit.school_id;

    // 2. Authorise: super_admin, or finance/owner/principal at this school.
    const role = rawRole(auth.user.role);
    const isSuperAdmin = role === "super_admin" || role === "admin";
    if (!isSuperAdmin) {
      const fm = await requireFeeManager(schoolId);
      if (!fm.ok) return { ok: false, error: fm.error };
    }

    const remaining = Number(credit.remaining_amount_kobo);
    if (amountKobo > remaining) {
      return {
        ok: false,
        error: `The available credit is ₦${Math.ceil(remaining / 100).toLocaleString()} — enter that amount or less.`,
      };
    }

    // 3. Load the invoice — must belong to the same school and pupil.
    const { data: inv, error: invErr } = await sb
      .from("invoices")
      .select("id, school_id, pupil_id, total_kobo, paid_kobo, status")
      .eq("id", data.invoiceId)
      .maybeSingle();
    if (invErr || !inv) return { ok: false, error: "Invoice not found." };
    if (inv.school_id !== schoolId || inv.pupil_id !== credit.pupil_id) {
      return { ok: false, error: "This credit cannot be applied to that invoice." };
    }

    const total = Number(inv.total_kobo ?? 0);
    const currentPaid = Number(inv.paid_kobo ?? 0);
    const outstanding = Math.max(0, total - currentPaid);
    if (outstanding <= 0) return { ok: false, error: "This invoice is already fully paid." };

    // Cap at the invoice's outstanding balance — never overpay (same rule as
    // the automatic carry-forward in paystack.server.ts applyAvailableCredits).
    const appliedKobo = Math.min(amountKobo, outstanding);

    // 4. Decrement the credit (optimistic concurrency — abort if changed).
    const newUsed = Number(credit.used_amount_kobo) + appliedKobo;
    const newRemaining = remaining - appliedKobo;
    const { data: upd, error: updErr } = await sb
      .from("fee_credits")
      .update({ used_amount_kobo: newUsed, remaining_amount_kobo: newRemaining })
      .eq("id", credit.id)
      .eq("remaining_amount_kobo", remaining)
      .select("id")
      .maybeSingle();
    if (updErr || !upd) return { ok: false, error: "This credit was just changed — please retry." };

    // 5. Record the allocation (roll the credit back on failure to stay consistent).
    const { data: alloc, error: allocErr } = await sb
      .from("fee_credit_allocations")
      .insert({
        fee_credit_id: credit.id,
        school_id: schoolId,
        pupil_id: credit.pupil_id,
        invoice_id: inv.id,
        amount_kobo: appliedKobo,
      })
      .select("id")
      .single();
    if (allocErr || !alloc) {
      await sb
        .from("fee_credits")
        .update({ used_amount_kobo: Number(credit.used_amount_kobo), remaining_amount_kobo: remaining })
        .eq("id", credit.id);
      return { ok: false, error: allocErr?.message ?? "Could not record the allocation." };
    }

    // 6. Update the invoice's paid_kobo + status — same formula as the existing
    //    Paystack / carry-forward write paths (unpaid / part_paid / paid).
    const newPaid = currentPaid + appliedKobo;
    const newStatus = newPaid >= total ? "paid" : newPaid <= 0 ? "unpaid" : "part_paid";
    await sb.from("invoices").update({ paid_kobo: newPaid, status: newStatus }).eq("id", inv.id);

    // 7. Audit.
    await sb.from("audit_log").insert({
      actor: auth.user.userId,
      school_id: schoolId,
      action: "fee_credit_allocated",
      entity: "fee_credit",
      entity_id: credit.id,
      meta: {
        allocation_id: alloc.id,
        invoice_id: inv.id,
        amount_kobo: appliedKobo,
        pupil_id: credit.pupil_id,
      },
    });

    return { ok: true, appliedKobo, newRemainingKobo: newRemaining, allocationId: alloc.id };
  });
