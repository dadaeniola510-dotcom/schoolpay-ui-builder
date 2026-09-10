/**
 * Server functions for multi-campus management.
 *
 * Only owners can create / archive campuses. Principals are campus-scoped
 * (see RLS in 0010_multi_campus.sql) but cannot manage campus lifecycle.
 *
 * Single-campus schools are completely unaffected — the campus_id on
 * user_roles stays NULL and RLS falls back to school-level scoping.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireAuth } from "./auth-guard.server";

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

export type CampusRow = {
  id: string;
  school_id: string;
  name: string;
  address: string | null;
  campus_code: string;
  is_main_campus: boolean;
  archived_at: string | null;
  created_at: string;
};

export type CreateCampusInput = {
  schoolId: string;
  name: string;
  address?: string;
};

export type CreateCampusResult =
  | { ok: true; campus: CampusRow }
  | { ok: false; error: string };

export type ArchiveCampusResult =
  | { ok: true }
  | { ok: false; error: string };

export type CampusCountResult =
  | { ok: true; count: number; campuses: CampusRow[] }
  | { ok: false; error: string };

/**
 * Generates a unique campus_code from a campus name. e.g. "Annex" → "ANNEX".
 * Ensures uniqueness within the school by appending a number if needed.
 */
async function generateCampusCode(
  sb: ReturnType<typeof svcClient>,
  schoolId: string,
  name: string,
): Promise<string> {
  const base = name
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 8) || "CAMPUS";

  // Check if base code is taken
  const { data: existing } = await sb
    .from("campuses")
    .select("campus_code")
    .eq("school_id", schoolId)
    .like("campus_code", base + "%");

  if (!existing || existing.length === 0) return base;

  // Find next available suffix
  const usedCodes = new Set(existing.map((r: { campus_code: string }) => r.campus_code));
  let suffix = 1;
  while (usedCodes.has(base + suffix)) suffix++;
  return base + suffix;
}

/**
 * Lists all non-archived campuses for a school (service role).
 * Also returns the total count for the campus-switcher visibility check.
 */
export async function getCampusesForSchool(
  schoolId: string,
): Promise<{ count: number; campuses: CampusRow[] }> {
  const sb = svcClient();
  const { data, error } = await sb
    .from("campuses")
    .select("*")
    .eq("school_id", schoolId)
    .is("archived_at", null)
    .order("is_main_campus", { ascending: false })
    .order("created_at", { ascending: true });

  if (error) return { count: 0, campuses: [] };
  const campuses = (data ?? []) as CampusRow[];
  return { count: campuses.length, campuses };
}

/**
 * Client-callable: get campuses for the caller's school.
 */
export const getCampusesServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string }) => input)
  .handler(async ({ data }): Promise<CampusCountResult> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    if (!auth.user.schoolId || auth.user.schoolId !== data.schoolId) {
      return { ok: false, error: "You do not have access to this school." };
    }

    const { count, campuses } = await getCampusesForSchool(data.schoolId);
    return { ok: true, count, campuses };
  });

/**
 * Creates a new campus. Owner-only.
 * The campus_code is auto-generated from the name but can be edited later.
 */
export const createCampusServer = createServerFn({ method: "POST" })
  .validator((input: CreateCampusInput) => input)
  .handler(async ({ data }): Promise<CreateCampusResult> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    if (!auth.user.schoolId || auth.user.schoolId !== data.schoolId) {
      return { ok: false, error: "You do not have access to this school." };
    }
    if (auth.user.role !== "owner") {
      return { ok: false, error: "Only the school owner can manage campuses." };
    }

    const name = data.name.trim();
    if (!name) return { ok: false, error: "Campus name is required." };

    const sb = svcClient();
    const campusCode = await generateCampusCode(sb, data.schoolId, name);

    const { data: campus, error } = await sb
      .from("campuses")
      .insert({
        school_id: data.schoolId,
        name,
        address: data.address?.trim() || null,
        campus_code: campusCode,
        is_main_campus: false,
      })
      .select("*")
      .single();

    if (error) return { ok: false, error: error.message };
    return { ok: true, campus: campus as CampusRow };
  });

/**
 * Archives a campus (soft-delete). Blocked if the campus has pupils or classes
 * attached — instead, the campus is archived but retains its data.
 * Main Campus cannot be archived.
 */
export const archiveCampusServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string; campusId: string }) => input)
  .handler(async ({ data }): Promise<ArchiveCampusResult> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    if (!auth.user.schoolId || auth.user.schoolId !== data.schoolId) {
      return { ok: false, error: "You do not have access to this school." };
    }
    if (auth.user.role !== "owner") {
      return { ok: false, error: "Only the school owner can archive campuses." };
    }

    const sb = svcClient();

    // Verify the campus belongs to this school and isn't the main campus
    const { data: campus, error: campErr } = await sb
      .from("campuses")
      .select("id, is_main_campus, archived_at")
      .eq("id", data.campusId)
      .eq("school_id", data.schoolId)
      .maybeSingle();
    if (campErr || !campus) return { ok: false, error: "Campus not found." };
    if (campus.is_main_campus) {
      return { ok: false, error: "The Main Campus cannot be archived." };
    }
    if (campus.archived_at) {
      return { ok: false, error: "Campus is already archived." };
    }

    // Check for attached pupils or classes
    const { count: pupilCount } = await sb
      .from("pupils")
      .select("id", { count: "exact", head: true })
      .eq("campus_id", data.campusId);
    const { count: classCount } = await sb
      .from("classes")
      .select("id", { count: "exact", head: true })
      .eq("campus_id", data.campusId);

    const hasAttachments = (pupilCount ?? 0) > 0 || (classCount ?? 0) > 0;

    if (hasAttachments) {
      return {
        ok: false,
        error:
          `This campus has ${pupilCount ?? 0} pupil(s) and ${classCount ?? 0} class(es) attached. ` +
          "Please reassign them to another campus before archiving, or move pupils and delete classes first.",
      };
    }

    // Safe to archive — no attachments
    const { error: archiveErr } = await sb
      .from("campuses")
      .update({ archived_at: new Date().toISOString() })
      .eq("id", data.campusId);

    if (archiveErr) return { ok: false, error: archiveErr.message };
    return { ok: true };
  });

/**
 * Updates a campus's name, address, or campus_code. Owner-only.
 */
export const updateCampusServer = createServerFn({ method: "POST" })
  .validator(
    (input: {
      schoolId: string;
      campusId: string;
      name?: string;
      address?: string;
      campusCode?: string;
    }) => input,
  )
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    if (!auth.user.schoolId || auth.user.schoolId !== data.schoolId) {
      return { ok: false, error: "You do not have access to this school." };
    }
    if (auth.user.role !== "owner") {
      return { ok: false, error: "Only the school owner can edit campuses." };
    }

    const sb = svcClient();
    const updates: Record<string, string> = {};
    if (data.name !== undefined) updates["name"] = data.name.trim();
    if (data.address !== undefined) updates["address"] = data.address.trim() || "";
    if (data.campusCode !== undefined) {
      updates["campus_code"] = data.campusCode.toUpperCase().replace(/[^A-Z0-9]/g, "");
    }

    if (Object.keys(updates).length === 0) return { ok: true };

    const { error } = await sb
      .from("campuses")
      .update(updates)
      .eq("id", data.campusId)
      .eq("school_id", data.schoolId);

    if (error) return { ok: false, error: error.message };
    return { ok: true };
  });

/* ------------------------------------------------------------------ */
/* Assign a staff member to a campus (or clear to school-wide)        */
/* ------------------------------------------------------------------ */

export type AssignCampusResult =
  | { ok: true }
  | { ok: false; error: string };

/**
 * Owner-only: sets campus_id on a staff member's user_roles row.
 * Pass campusId = null to make the staff member school-wide (all campuses).
 * Owners cannot be assigned to a campus — they are always school-wide.
 */
export const assignCampusToStaffServer = createServerFn({ method: "POST" })
  .validator(
    (input: { schoolId: string; userId: string; campusId: string | null }) => input,
  )
  .handler(async ({ data }): Promise<AssignCampusResult> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    if (!auth.user.schoolId || auth.user.schoolId !== data.schoolId) {
      return { ok: false, error: "You do not have access to this school." };
    }
    if (auth.user.role !== "owner") {
      return { ok: false, error: "Only the school owner can assign staff to campuses." };
    }

    const sb = svcClient();

    // Verify the staff member belongs to this school
    const { data: userRole, error: roleErr } = await sb
      .from("user_roles")
      .select("role")
      .eq("user_id", data.userId)
      .eq("school_id", data.schoolId)
      .maybeSingle();
    if (roleErr || !userRole) {
      return { ok: false, error: "Staff member not found in this school." };
    }
    if (userRole.role === "owner") {
      return { ok: false, error: "Owners are school-wide and cannot be assigned to a campus." };
    }

    // If campusId is provided, verify it belongs to this school and is active
    if (data.campusId) {
      const { data: campus, error: campErr } = await sb
        .from("campuses")
        .select("id")
        .eq("id", data.campusId)
        .eq("school_id", data.schoolId)
        .is("archived_at", null)
        .maybeSingle();
      if (campErr || !campus) {
        return { ok: false, error: "Campus not found." };
      }
    }

    const { error: updateErr } = await sb
      .from("user_roles")
      .update({ campus_id: data.campusId })
      .eq("user_id", data.userId)
      .eq("school_id", data.schoolId);

    if (updateErr) return { ok: false, error: updateErr.message };
    return { ok: true };
  });
