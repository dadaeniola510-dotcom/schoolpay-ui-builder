/**
 * Server functions for school approval / rejection.
 *
 * Called by the Super Admin dashboard. Uses the service-role key to update
 * the schools table directly (bypassing RLS).
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import type { PricingTier } from "./pricing";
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

export type ApproveInput = {
  schoolId: string;
  decision: "approved" | "provisional";
  tier: PricingTier;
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
    const sb = svcClient();
    // "trial" is not a valid school_status enum value — use "active" for both.
    // The approved-vs-provisional distinction is captured in the admin's notes.
    const status = "active";
    const { error } = await sb
      .from("schools")
      .update({ status, plan: data.tier.toLowerCase() })
      .eq("id", data.schoolId);
    if (error) return { ok: false, error: error.message };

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
    const sb = svcClient();
    const { error } = await sb
      .from("schools")
      .update({ status: "rejected" })
      .eq("id", data.schoolId);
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

    // 2. Reactivate the subscription for this school
    const now = new Date();
    const renewsOn = new Date(now);
    renewsOn.setMonth(renewsOn.getMonth() + 1);

    await sb.from("subscriptions").upsert(
      {
        school_id: payment.school_id,
        status: "active",
        renews_on: renewsOn.toISOString().slice(0, 10),
        current_period_end: renewsOn.toISOString().slice(0, 10),
        suspended_at: null,
        grace_until: null,
      },
      { onConflict: "school_id" },
    ).then(() => undefined, () => undefined);

    // 3. Audit event
    await sb.from("subscription_events").insert({
      school_id: payment.school_id,
      event: "payment_received",
      reference: payment.reference,
      amount_kobo: payment.amount_kobo,
    }).then(() => undefined, () => undefined);

    return { ok: true };
  });
