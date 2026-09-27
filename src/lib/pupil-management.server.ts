/**
 * Server functions for pupil class assignment and management.
 *
 * All operations verify:
 *   1. The caller is a principal or owner (via auth-guard)
 *   2. The caller's school matches the school being acted on
 *   3. The target class belongs to the same school
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireSchoolAdmin } from "./auth-guard.server";

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

export type AssignPupilClassResult =
  | { ok: true }
  | { ok: false; error: string };

export type BulkAssignPupilClassResult =
  | { ok: true; updated: number }
  | { ok: false; error: string };

/* ------------------------------------------------------------------ */
/* Assign a single pupil to a class                                    */
/* ------------------------------------------------------------------ */

export const assignPupilClassServer = createServerFn({ method: "POST" })
  .validator(
    (input: { pupilId: string; classId: string | null; schoolId: string }) => input,
  )
  .handler(async ({ data }): Promise<AssignPupilClassResult> => {
    const auth = await requireSchoolAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };

    const sb = svcClient();

    // Verify the pupil belongs to this school
    const { data: pupil, error: pupilErr } = await sb
      .from("pupils")
      .select("school_id, campus_id")
      .eq("id", data.pupilId)
      .maybeSingle();
    if (pupilErr || !pupil) return { ok: false, error: "Pupil not found." };
    if (pupil.school_id !== data.schoolId) {
      return { ok: false, error: "Pupil does not belong to this school." };
    }

    // Campus scoping: a campus-restricted principal can only manage pupils
    // and classes on their own campus.
    if (auth.user.role === "principal" && auth.user.campusId) {
      if (pupil.campus_id && pupil.campus_id !== auth.user.campusId) {
        return { ok: false, error: "You can only manage pupils in your campus." };
      }
    }

    // Verify the class belongs to this school (if assigning one)
    let classCampusId: string | null = null;
    if (data.classId) {
      const { data: cls, error: clsErr } = await sb
        .from("classes")
        .select("school_id, campus_id")
        .eq("id", data.classId)
        .maybeSingle();
      if (clsErr || !cls) return { ok: false, error: "Class not found." };
      if (cls.school_id !== data.schoolId) {
        return { ok: false, error: "Cannot assign a class from another school." };
      }
      classCampusId = cls.campus_id;

      // Campus scoping: a campus-restricted principal can only assign to
      // classes on their own campus.
      if (auth.user.role === "principal" && auth.user.campusId) {
        if (classCampusId && classCampusId !== auth.user.campusId) {
          return { ok: false, error: "You can only assign classes in your campus." };
        }
      }
    }

    // Update the pupil's class AND campus_id to match the class's campus.
    // This ensures the pupil moves with their class — a pupil assigned to
    // a Campus B class should be on Campus B.
    const updates: Record<string, string | null> = { class_id: data.classId };
    if (data.classId) {
      updates["campus_id"] = classCampusId;
    }

    const { error: updateErr } = await sb
      .from("pupils")
      .update(updates)
      .eq("id", data.pupilId)
      .eq("school_id", data.schoolId);

    if (updateErr) return { ok: false, error: updateErr.message };
    return { ok: true };
  });

/* ------------------------------------------------------------------ */
/* Bulk assign multiple pupils to a class                              */
/* ------------------------------------------------------------------ */

export const bulkAssignPupilClassServer = createServerFn({ method: "POST" })
  .validator(
    (input: { pupilIds: string[]; classId: string; schoolId: string }) => input,
  )
  .handler(async ({ data }): Promise<BulkAssignPupilClassResult> => {
    const auth = await requireSchoolAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };

    const sb = svcClient();

    // Verify the class belongs to this school
    const { data: cls, error: clsErr } = await sb
      .from("classes")
      .select("school_id, campus_id")
      .eq("id", data.classId)
      .maybeSingle();
    if (clsErr || !cls) return { ok: false, error: "Class not found." };
    if (cls.school_id !== data.schoolId) {
      return { ok: false, error: "Cannot assign a class from another school." };
    }

    // Campus scoping: a campus-restricted principal can only assign to
    // classes on their own campus.
    if (auth.user.role === "principal" && auth.user.campusId) {
      if (cls.campus_id && cls.campus_id !== auth.user.campusId) {
        return { ok: false, error: "You can only assign classes in your campus." };
      }
    }

    // Update all pupils — school_id filter prevents cross-school access.
    // Also update campus_id to match the class's campus.
    const { error: updateErr } = await sb
      .from("pupils")
      .update({ class_id: data.classId, campus_id: cls.campus_id })
      .in("id", data.pupilIds)
      .eq("school_id", data.schoolId);

    if (updateErr) return { ok: false, error: updateErr.message };

    // Count how many were updated
    const { count } = await sb
      .from("pupils")
      .select("id", { count: "exact", head: true })
      .in("id", data.pupilIds)
      .eq("school_id", data.schoolId)
      .eq("class_id", data.classId);

    return { ok: true, updated: count ?? data.pupilIds.length };
  });
