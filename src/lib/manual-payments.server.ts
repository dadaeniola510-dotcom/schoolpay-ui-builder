/**
 * Manual (off-platform) fee payments — server functions.
 *
 * Finance staff record cash payments and direct bank transfers received in
 * person or at the bank — money that never went through the online Paystack
 * flow. This REUSES the same write path as Paystack payments
 * (findOrCreateInvoice + applyFeePayment from paystack.server.ts), so the
 * pupil's invoice paid_kobo, fee status, payment history and parent
 * dashboard all update identically regardless of how the money arrived.
 *
 * Every recording writes an audit_log entry naming the staff member who
 * entered it, the method, amount and reference.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireFeeManager } from "./auth-guard.server";
import { applyFeePayment, findOrCreateInvoice } from "./paystack.server";

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

export type RecordManualPaymentInput = {
  schoolId: string;
  pupilId: string;
  amountKobo: number;
  method: "cash" | "bank_transfer";
  /** Date the money was received, yyyy-mm-dd. */
  dateReceived: string;
  reference?: string | null;
  note?: string | null;
};

export type RecordManualPaymentResult =
  | { ok: true; reference: string }
  | { ok: false; error: string };

export const recordManualPaymentServer = createServerFn({ method: "POST" })
  .validator((input: RecordManualPaymentInput) => input)
  .handler(async ({ data }): Promise<RecordManualPaymentResult> => {
    // Authorise: finance staff / owner, or principal when the owner enabled it.
    const auth = await requireFeeManager(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };

    if (!Number.isInteger(data.amountKobo) || data.amountKobo <= 0) {
      return { ok: false, error: "Enter an amount greater than zero." };
    }
    if (data.method !== "cash" && data.method !== "bank_transfer") {
      return { ok: false, error: "Payment method must be Cash or Bank transfer." };
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.dateReceived)) {
      return { ok: false, error: "Enter the date the payment was received." };
    }

    const sb = svcClient();

    // 1. Pupil must belong to this school.
    const { data: pupil } = await sb.from("pupils")
      .select("id, class_id, admission_no, parent_id")
      .eq("id", data.pupilId)
      .eq("school_id", data.schoolId)
      .maybeSingle();
    if (!pupil) return { ok: false, error: "Pupil not found in this school." };

    // 2. Find or create the pupil's fee invoice — same as the online flow.
    const inv = await findOrCreateInvoice(sb, {
      schoolId: data.schoolId,
      pupilId: pupil.id,
      classId: pupil.class_id,
      admissionNo: pupil.admission_no,
    });
    if (!inv.ok) return { ok: false, error: inv.error };

    const outstandingKobo = inv.totalKobo - inv.paidKobo;
    if (data.amountKobo > outstandingKobo) {
      const naira = Math.ceil(outstandingKobo / 100).toLocaleString();
      return { ok: false, error: `Amount exceeds the pupil's outstanding balance of ₦${naira}.` };
    }

    // 3. Reference — supplied or auto-generated; must be unique.
    const reference = (data.reference ?? "").trim() || `MNL-${Date.now().toString(36).toUpperCase()}`;
    const { data: dupe } = await sb.from("payments")
      .select("id")
      .eq("reference", reference)
      .maybeSingle();
    if (dupe) return { ok: false, error: "That reference is already used by another payment." };

    // 4. Apply the payment through the SAME write path as Paystack payments.
    const result = await applyFeePayment(sb, {
      schoolId: data.schoolId,
      invoiceId: inv.invoiceId,
      pupilId: pupil.id,
      paidBy: pupil.parent_id ?? null,
      amountKobo: data.amountKobo,
      channel: data.method,
      reference,
      paidAt: `${data.dateReceived}T12:00:00.000Z`,
    });
    if (!result.paymentId) return { ok: false, error: "Could not save the payment. Please try again." };

    // 5. Audit trail — who recorded it, when, and what.
    await sb.from("audit_log").insert({
      actor: auth.user.userId,
      school_id: data.schoolId,
      action: "manual_payment_recorded",
      entity: "payment",
      entity_id: result.paymentId,
      meta: {
        amount_kobo: data.amountKobo,
        method: data.method,
        reference,
        pupil_id: pupil.id,
        note: (data.note ?? "").trim() || null,
      },
    });

    return { ok: true, reference };
  });
