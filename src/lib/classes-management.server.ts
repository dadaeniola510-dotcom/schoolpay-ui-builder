/**
 * Server functions for class management (create, rename, archive).
 *
 * Owners can manage any class in their school. Principals are campus-scoped:
 * they can only create/rename/archive classes in their assigned campus.
 * If a principal has campus_id = null (school-wide), they can manage all classes.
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

export type CreateClassResult =
  | { ok: true; class: { id: string; name: string; campus_id: string | null } }
  | { ok: false; error: string };

export type RenameClassResult =
  | { ok: true }
  | { ok: false; error: string };

export type ArchiveClassResult =
  | { ok: true }
  | { ok: false; error: string };

/**
 * Creates a new class. Owner can specify any campus; principal is restricted
 * to their own campus (or school-wide if campus_id is null).
 */
export const createClassServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string; name: string; campusId: string | null }) => input)
  .handler(async ({ data }): Promise<CreateClassResult> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    if (!auth.user.schoolId || auth.user.schoolId !== data.schoolId) {
      return { ok: false, error: "You do not have access to this school." };
    }
    if (!["principal", "owner"].includes(auth.user.role)) {
      return { ok: false, error: "Only principals and owners can manage classes." };
    }

    const name = data.name.trim();
    if (!name) return { ok: false, error: "Class name is required." };

    // Determine the campus_id:
    // - Principal with campus_id: force their campus (ignore provided value)
    // - Owner or school-wide principal: use the provided campusId
    let campusId = data.campusId;
    if (auth.user.role === "principal" && auth.user.campusId) {
      campusId = auth.user.campusId;
    }

    const sb = svcClient();

    // If a campusId is provided, verify it belongs to this school and is active
    if (campusId) {
      const { data: campus, error: campErr } = await sb
        .from("campuses")
        .select("id")
        .eq("id", campusId)
        .eq("school_id", data.schoolId)
        .is("archived_at", null)
        .maybeSingle();
      if (campErr || !campus) {
        return { ok: false, error: "Selected campus not found." };
      }
    }

    const { data: classRow, error } = await sb
      .from("classes")
      .insert({
        school_id: data.schoolId,
        name,
        campus_id: campusId,
      })
      .select("id, name, campus_id")
      .single();

    if (error) return { ok: false, error: error.message };
    return { ok: true, class: classRow as { id: string; name: string; campus_id: string | null } };
  });

/**
 * Renames a class. Campus-scoped for principals.
 */
export const renameClassServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string; classId: string; name: string }) => input)
  .handler(async ({ data }): Promise<RenameClassResult> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    if (!auth.user.schoolId || auth.user.schoolId !== data.schoolId) {
      return { ok: false, error: "You do not have access to this school." };
    }
    if (!["principal", "owner"].includes(auth.user.role)) {
      return { ok: false, error: "Only principals and owners can manage classes." };
    }

    const name = data.name.trim();
    if (!name) return { ok: false, error: "Class name is required." };

    const sb = svcClient();

    // Verify the class belongs to this school and is active
    const { data: classRow, error: fetchErr } = await sb
      .from("classes")
      .select("id, campus_id")
      .eq("id", data.classId)
      .eq("school_id", data.schoolId)
      .is("archived_at", null)
      .maybeSingle();
    if (fetchErr || !classRow) return { ok: false, error: "Class not found." };

    // Campus scoping for principals
    if (auth.user.role === "principal" && auth.user.campusId) {
      if (classRow.campus_id !== auth.user.campusId) {
        return { ok: false, error: "You can only manage classes in your campus." };
      }
    }

    const { error } = await sb
      .from("classes")
      .update({ name })
      .eq("id", data.classId)
      .eq("school_id", data.schoolId);

    if (error) return { ok: false, error: error.message };
    return { ok: true };
  });

/**
 * Archives a class (soft delete). Blocked if the class has pupils.
 * Campus-scoped for principals.
 */
export const archiveClassServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string; classId: string }) => input)
  .handler(async ({ data }): Promise<ArchiveClassResult> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    if (!auth.user.schoolId || auth.user.schoolId !== data.schoolId) {
      return { ok: false, error: "You do not have access to this school." };
    }
    if (!["principal", "owner"].includes(auth.user.role)) {
      return { ok: false, error: "Only principals and owners can manage classes." };
    }

    const sb = svcClient();

    // Verify the class belongs to this school and is active
    const { data: classRow, error: fetchErr } = await sb
      .from("classes")
      .select("id, campus_id, name")
      .eq("id", data.classId)
      .eq("school_id", data.schoolId)
      .is("archived_at", null)
      .maybeSingle();
    if (fetchErr || !classRow) return { ok: false, error: "Class not found." };

    // Campus scoping for principals
    if (auth.user.role === "principal" && auth.user.campusId) {
      if (classRow.campus_id !== auth.user.campusId) {
        return { ok: false, error: "You can only manage classes in your campus." };
      }
    }

    // Check for attached pupils
    const { count: pupilCount } = await sb
      .from("pupils")
      .select("id", { count: "exact", head: true })
      .eq("class_id", data.classId);

    if ((pupilCount ?? 0) > 0) {
      return {
        ok: false,
        error: `This class has ${pupilCount} pupil(s) enrolled. Please reassign them before archiving.`,
      };
    }

    const { error: archiveErr } = await sb
      .from("classes")
      .update({ archived_at: new Date().toISOString() })
      .eq("id", data.classId);

    if (archiveErr) return { ok: false, error: archiveErr.message };
    await sb.from("audit_log").insert({ actor: auth.user.userId, school_id: data.schoolId, action: "class_archived", entity: "class", entity_id: data.classId, meta: { title: classRow.name } });
    return { ok: true };
  });

// ---------------------------------------------------------------------------
// Archived classes: list, restore, delete
// ---------------------------------------------------------------------------

async function classActor(schoolId: string) {
  const auth = await requireAuth();
  if (!auth.ok) return { ok: false as const, error: auth.error };
  if (!auth.user.schoolId || auth.user.schoolId !== schoolId) {
    return { ok: false as const, error: "You do not have access to this school." };
  }
  if (!["principal", "owner"].includes(auth.user.role)) {
    return { ok: false as const, error: "Only principals and owners can manage classes." };
  }
  return { ok: true as const, user: auth.user };
}

export const listArchivedClassesServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string }) => input)
  .handler(
    async ({ data }): Promise<
      { ok: true; classes: { id: string; name: string; campus_id: string | null }[] } | { ok: false; error: string }
    > => {
      const a = await classActor(data.schoolId);
      if (!a.ok) return a;
      let q = svcClient()
        .from("classes")
        .select("id, name, campus_id")
        .eq("school_id", data.schoolId)
        .not("archived_at", "is", null)
        .order("name", { ascending: true });
      if (a.user.role === "principal" && a.user.campusId) q = q.eq("campus_id", a.user.campusId);
      const { data: rows, error } = await q;
      if (error) return { ok: false, error: error.message };
      return { ok: true, classes: rows ?? [] };
    },
  );

export const restoreClassServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string; classId: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const a = await classActor(data.schoolId);
    if (!a.ok) return a;
    const sb = svcClient();
    const { data: row } = await sb
      .from("classes")
      .select("id, campus_id")
      .eq("id", data.classId)
      .eq("school_id", data.schoolId)
      .not("archived_at", "is", null)
      .maybeSingle();
    if (!row) return { ok: false, error: "Archived class not found." };
    if (a.user.role === "principal" && a.user.campusId && row.campus_id !== a.user.campusId) {
      return { ok: false, error: "You can only manage classes in your campus." };
    }
    const { error } = await sb.from("classes").update({ archived_at: null }).eq("id", data.classId);
    if (error) return { ok: false, error: error.message };
    await sb.from("audit_log").insert({ actor: a.user.userId, school_id: data.schoolId, action: "class_restored", entity: "class", entity_id: data.classId });
    return { ok: true };
  });

/** Permanently deletes a class. Only allowed when no pupils are in it. */
export const deleteClassServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string; classId: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const a = await classActor(data.schoolId);
    if (!a.ok) return a;
    const sb = svcClient();
    const { data: row } = await sb
      .from("classes")
      .select("id, campus_id, name")
      .eq("id", data.classId)
      .eq("school_id", data.schoolId)
      .maybeSingle();
    if (!row) return { ok: false, error: "Class not found." };
    if (a.user.role === "principal" && a.user.campusId && row.campus_id !== a.user.campusId) {
      return { ok: false, error: "You can only manage classes in your campus." };
    }
    const { count } = await sb.from("pupils").select("id", { count: "exact", head: true }).eq("class_id", data.classId);
    if ((count ?? 0) > 0) {
      return { ok: false, error: `${count} pupil(s) are in this class. Move them to another class first.` };
    }
    const { error } = await sb.from("classes").delete().eq("id", data.classId);
    if (error) {
      if (error.code === "23503") {
        return {
          ok: false,
          error: `"${row.name}" has exams, timetable, attendance or other records attached, so it cannot be deleted. Keep it archived instead.`,
        };
      }
      return { ok: false, error: error.message };
    }
    await sb.from("audit_log").insert({ actor: a.user.userId, school_id: data.schoolId, action: "class_deleted", entity: "class", entity_id: data.classId, meta: { title: row.name } });
    return { ok: true };
  });
