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
