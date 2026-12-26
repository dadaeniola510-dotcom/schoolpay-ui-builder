/**
 * Server functions for school approval / rejection.
 *
 * Called by the Super Admin dashboard. Uses the service-role key to update
 * the schools table directly (bypassing RLS).
 */
import { applyBillingPayment, quoteBilling } from "./licence-billing.server";
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { seedDefaultClasses } from "./classes.server";
import { requireSuperAdmin } from "./auth-guard.server";

/**
 * Creates a "Main Campus" for a school if one doesn't already exist.
 * Also sets campus_id on any existing classes that don't have one.
 * Called after school approval. Idempotent.
 */
async function ensureMainCampus(schoolId: string): Promise<void> {
  const sb = svcClient();
  // Check if a main campus already exists
  const { data: existing } = await sb
    .from("campuses")
    .select("id")
    .eq("school_id", schoolId)
    .eq("is_main_campus", true)
    .maybeSingle();
  if (existing) {
    // Backfill campus_id on any classes missing it
    await sb
      .from("classes")
      .update({ campus_id: existing.id })
      .eq("school_id", schoolId)
      .is("campus_id", null);
    return;
  }
  // Create Main Campus
  const { data: campus, error: campErr } = await sb
    .from("campuses")
    .insert({
      school_id: schoolId,
      name: "Main Campus",
      campus_code: "MAIN",
      is_main_campus: true,
    })
    .select("id")
    .single();
  if (campErr || !campus) return;
  // Set campus_id on all existing classes for this school
  await sb
    .from("classes")
    .update({ campus_id: campus.id })
    .eq("school_id", schoolId)
    .is("campus_id", null);
}

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

/** Mirrors the admin's decision onto the application row the owner can read. */
async function recordReview(
  sb: ReturnType<typeof svcClient>,
  schoolId: string,
  adminId: string,
  status: "approved" | "provisional" | "rejected",
  note: string | null,
): Promise<void> {
  const { error } = await sb
    .from("school_applications")
    .update({
      review_status: status,
      review_note: note,
      reviewed_by: adminId,
      reviewed_at: new Date().toISOString(),
    })
    .eq("school_id", schoolId);
  if (error) console.error("[approve] could not record application review:", error.message);
}

export type ApproveInput = {
  schoolId: string;
  decision: "approved" | "provisional";
  /** Verification checks the reviewer ticked (recorded with the decision). */
  checks?: string[];
  notes?: string;
};

export type RejectInput = {
  schoolId: string;
  reason: string;
  notes?: string;
};

export type SchoolDecisionResult =
  | { ok: true }
  | { ok: false; error: string };

export const approveSchoolServer = createServerFn({ method: "POST" })
  .validator((input: ApproveInput) => input)
  .handler(async ({ data }): Promise<SchoolDecisionResult> => {
    const auth = await requireSuperAdmin();
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();
    // "trial" is not a valid school_status enum value — use "active" for both.
    // The approved-vs-provisional distinction is captured in the admin's notes.
    const status = "active";
    const { error } = await sb
      .from("schools")
      .update({ status })
      .eq("id", data.schoolId);
    if (error) return { ok: false, error: error.message };

    // School size is worked out from the real pupil count, so nothing is assigned here.
    const note = [
      data.checks && data.checks.length > 0 ? `Verified: ${data.checks.join(", ")}.` : null,
      data.notes?.trim() || null,
    ]
      .filter(Boolean)
      .join(" ");
    await recordReview(sb, data.schoolId, auth.user.userId, data.decision, note || null);
    await sb.from("audit_log").insert({
      actor: auth.user.userId,
      school_id: data.schoolId,
      action: data.decision === "provisional" ? "School approved provisionally" : "School approved",
      entity: "school",
      entity_id: data.schoolId,
      meta: { checks: data.checks ?? [], note: data.notes ?? null },
    });

    // Seed default Nigerian class structure (Creche → SS 3) for this school.
    // Idempotent — skips classes that already exist by name.
    await seedDefaultClasses(data.schoolId);

    // Ensure a Main Campus exists and all classes have campus_id set.
    await ensureMainCampus(data.schoolId);

    return { ok: true };
  });

export const rejectSchoolServer = createServerFn({ method: "POST" })
  .validator((input: RejectInput) => input)
  .handler(async ({ data }): Promise<SchoolDecisionResult> => {
    const auth = await requireSuperAdmin();
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();
    const { error } = await sb
      .from("schools")
      .update({ status: "rejected" })
      .eq("id", data.schoolId);
    if (error) return { ok: false, error: error.message };
    // The reason is shown to the owner on their status page.
    await recordReview(sb, data.schoolId, auth.user.userId, "rejected", data.reason || data.notes || null);
    await sb.from("audit_log").insert({
      actor: auth.user.userId,
      school_id: data.schoolId,
      action: "School rejected",
      entity: "school",
      entity_id: data.schoolId,
      meta: { reason: data.reason, note: data.notes ?? null },
    });
    return { ok: true };
  });

/** Admin marks an application as being actively reviewed (visible to the owner). */
export const markInReviewServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string }) => input)
  .handler(async ({ data }): Promise<SchoolDecisionResult> => {
    const auth = await requireSuperAdmin();
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();
    const { error } = await sb
      .from("school_applications")
      .update({ review_status: "in_review", reviewed_by: auth.user.userId })
      .eq("school_id", data.schoolId)
      .eq("review_status", "submitted");
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  });

export type SuspendInput = { schoolId: string };

export const suspendSchoolServer = createServerFn({ method: "POST" })
  .validator((input: SuspendInput) => input)
  .handler(async ({ data }): Promise<SchoolDecisionResult> => {
    const auth = await requireSuperAdmin();
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();
    const { error } = await sb
      .from("schools")
      .update({ status: "suspended" })
      .eq("id", data.schoolId);
    if (error) return { ok: false, error: error.message };
    await sb.from("audit_log").insert({ actor: auth.user.userId, school_id: data.schoolId, action: "School suspended", entity: "school", entity_id: data.schoolId });
    return { ok: true };
  });

export const reactivateSchoolServer = createServerFn({ method: "POST" })
  .validator((input: SuspendInput) => input)
  .handler(async ({ data }): Promise<SchoolDecisionResult> => {
    const auth = await requireSuperAdmin();
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();
    const { error } = await sb
      .from("schools")
      .update({ status: "active" })
      .eq("id", data.schoolId);
    if (error) return { ok: false, error: error.message };
    await sb.from("audit_log").insert({ actor: auth.user.userId, school_id: data.schoolId, action: "School reactivated", entity: "school", entity_id: data.schoolId });
    return { ok: true };
  });

export type ConfirmPaymentInput = { paymentId: string };

export const confirmSubscriptionPaymentServer = createServerFn({ method: "POST" })
  .validator((input: ConfirmPaymentInput) => input)
  .handler(async ({ data }): Promise<SchoolDecisionResult> => {
    const auth = await requireSuperAdmin();
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();

    // 1. Mark the payment as success
    const { data: payment, error: payErr } = await sb
      .from("payments")
      .select("id,school_id,reference,amount_kobo")
      .eq("id", data.paymentId)
      .maybeSingle();
    if (payErr || !payment) return { ok: false, error: payErr?.message ?? "Payment not found." };

    const { error: updErr } = await sb
      .from("payments")
      .update({ status: "success" })
      .eq("id", data.paymentId);
    if (updErr) return { ok: false, error: updErr.message };

    // 2. Apply the licence / management-fee / upgrade rules. The kind and plan
    //    come from the school's current billing state (licence not bought yet
    //    -> licence; licence bought -> annual management fee).
    const quote = await quoteBilling(sb, payment.school_id, null);
    if (!quote.ok) return { ok: false, error: quote.error };
    const applied = await applyBillingPayment(sb, {
      schoolId: payment.school_id,
      kind: quote.kind,
      plan: quote.plan,
      amountKobo: payment.amount_kobo,
      reference: payment.reference,
    });
    if (!applied.ok) return { ok: false, error: applied.error };
    await sb.from("audit_log").insert({ actor: auth.user.userId, school_id: payment.school_id, action: "Bank transfer confirmed", entity: "payment", entity_id: payment.id, meta: { reference: payment.reference } });

    return { ok: true };
  });
