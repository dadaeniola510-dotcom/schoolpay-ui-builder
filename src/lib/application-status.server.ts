/**
 * Lets a school owner read the review status of their own application.
 * The school and user come from the authenticated session, never from input.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireAuth } from "./auth-guard.server";

export type ApplicationStatus = {
  schoolName: string;
  schoolStatus: string;
  reviewStatus: "submitted" | "in_review" | "approved" | "provisional" | "rejected";
  reviewNote: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  structure: "single" | "multi";
  schoolType: string | null;
  state: string | null;
  estimatedPupils: number | null;
  existingWebsiteUrl: string | null;
  verifiedBy: "CAC" | "State MOE" | null;
  campuses: string[];
};

export type ApplicationStatusResult =
  | { ok: true; application: ApplicationStatus }
  | { ok: false; error: string };

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

export const getMyApplicationServer = createServerFn({ method: "GET" }).handler(
  async (): Promise<ApplicationStatusResult> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    if (!auth.user.schoolId) return { ok: false, error: "No school found for this account." };
    const sb = svcClient();

    const { data: school } = await sb
      .from("schools")
      .select("id, name, status")
      .eq("id", auth.user.schoolId)
      .maybeSingle();
    if (!school) return { ok: false, error: "School not found." };

    const { data: app } = await sb
      .from("school_applications")
      .select("*")
      .eq("school_id", school.id)
      .maybeSingle();

    const { data: campuses } = await sb
      .from("campuses")
      .select("name, is_main_campus")
      .eq("school_id", school.id)
      .is("archived_at", null)
      .order("is_main_campus", { ascending: false });

    // The row's status can lag the school's status for older registrations.
    const fallback = school.status === "active" ? "approved" : school.status === "rejected" ? "rejected" : "submitted";

    return {
      ok: true,
      application: {
        schoolName: school.name,
        schoolStatus: String(school.status),
        reviewStatus: (app?.review_status ?? fallback) as ApplicationStatus["reviewStatus"],
        reviewNote: app?.review_note ?? null,
        submittedAt: app?.submitted_at ?? null,
        reviewedAt: app?.reviewed_at ?? null,
        structure: app?.structure === "multi" ? "multi" : "single",
        schoolType: app?.school_type ?? null,
        state: app?.state ?? null,
        estimatedPupils: app?.estimated_pupils ?? null,
        existingWebsiteUrl: app?.existing_website_url ?? null,
        verifiedBy: app?.cac_document_path || app?.cac_number ? "CAC" : app?.moe_number ? "State MOE" : null,
        campuses: (campuses ?? []).map((c: any) => c.name as string),
      },
    };
  },
);
