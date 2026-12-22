/**
 * Server functions for teacher class/subject assignments and account deletion.
 *
 * Class assignment uses the existing `classes.teacher_id` column.
 * Subject assignment uses the `teacher_subjects` join table when available
 * (after running migration 0001_teacher_subjects.sql), falling back to
 * auth user `app_metadata.assigned_subjects` when the table doesn't exist yet.
 *
 * All privileged operations use the Supabase service role key (bypasses RLS)
 * AND verify the caller's identity + school ownership via auth-guard.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import {
  requireAuth,
  requireSchoolAdmin,
  teacherSubjectsTableExists,
} from "./auth-guard.server";

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type AssignClassResult =
  | { ok: true }
  | { ok: false; error: string };

export type AssignSubjectsResult =
  | { ok: true }
  | { ok: false; error: string };

export type UnassignResult =
  | { ok: true }
  | { ok: false; error: string };

export type DeleteTeacherResult =
  | { ok: true }
  | { ok: false; error: string };

export type TeacherSubjectsResult =
  | { ok: true; subjectIds: string[] }
  | { ok: false; error: string };

export type AllTeacherSubjectsResult =
  | { ok: true; data: Record<string, string[]> }
  | { ok: false; error: string };

export type CreateSubjectResult =
  | { ok: true; subject: { id: string; name: string; code: string | null } }
  | { ok: false; error: string };

export type DeleteSubjectResult =
  | { ok: true }
  | { ok: false; error: string };

export type OrphanedTeacherResult =
  | { ok: true; orphaned: boolean; teacherId: string }
  | { ok: false; error: string };

export type CleanupTeacherResult =
  | { ok: true }
  | { ok: false; error: string };

/* ------------------------------------------------------------------ */
/* Class assignment                                                    */
/* ------------------------------------------------------------------ */

export const assignTeacherClassServer = createServerFn({ method: "POST" })
  .validator(
    (input: { teacherUserId: string; classId: string | null; schoolId: string }) => input,
  )
  .handler(async ({ data }): Promise<AssignClassResult> => {
    // Verify caller is a principal/owner of THIS school
    const auth = await requireSchoolAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };

    const sb = svcClient();

    // Verify the class belongs to the same school
    if (data.classId) {
      const { data: cls, error: clsErr } = await sb
        .from("classes")
        .select("school_id")
        .eq("id", data.classId)
        .maybeSingle();
      if (clsErr || !cls) return { ok: false, error: "Class not found." };
      if (cls.school_id !== data.schoolId) {
        return { ok: false, error: "Cannot assign a class from another school." };
      }
    }

    // Verify the teacher belongs to the same school — fetch all rows
    // and check for a match (trigger may create a null-school_id row).
    const { data: teacherRoles } = await sb
      .from("user_roles")
      .select("school_id, role")
      .eq("user_id", data.teacherUserId)
      .eq("role", "teacher");
    const teacherRole = (teacherRoles ?? []).find((r) => r.school_id === data.schoolId);
    if (!teacherRole) {
      return { ok: false, error: "Teacher does not belong to this school." };
    }

    // 1. Clear this teacher from any other class in the same school
    const { error: clearError } = await sb
      .from("classes")
      .update({ teacher_id: null })
      .eq("teacher_id", data.teacherUserId)
      .eq("school_id", data.schoolId);
    if (clearError) return { ok: false, error: clearError.message };

    // 2. Assign the new class (if one was selected)
    if (data.classId) {
      const { error: assignError } = await sb
        .from("classes")
        .update({ teacher_id: data.teacherUserId })
        .eq("id", data.classId)
        .eq("school_id", data.schoolId);
      if (assignError) return { ok: false, error: assignError.message };
    }

    return { ok: true };
  });

/* ------------------------------------------------------------------ */
/* Subject assignment (via teacher_subjects table or app_metadata)    */
/* ------------------------------------------------------------------ */

export const assignTeacherSubjectsServer = createServerFn({ method: "POST" })
  .validator(
    (input: { teacherUserId: string; subjectIds: string[]; schoolId: string }) => input,
  )
  .handler(async ({ data }): Promise<AssignSubjectsResult> => {
    // Verify caller is a principal/owner of THIS school
    const auth = await requireSchoolAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };

    const sb = svcClient();

    // Verify the teacher belongs to the same school — fetch all rows
    // and check for a match (trigger may create a null-school_id row).
    const { data: teacherRoles } = await sb
      .from("user_roles")
      .select("school_id, role")
      .eq("user_id", data.teacherUserId)
      .eq("role", "teacher");
    const teacherRole = (teacherRoles ?? []).find((r) => r.school_id === data.schoolId);
    if (!teacherRole) {
      return { ok: false, error: "Teacher does not belong to this school." };
    }

    // Verify all subjects belong to the same school
    if (data.subjectIds.length > 0) {
      const { data: subjects } = await sb
        .from("subjects")
        .select("id, school_id")
        .in("id", data.subjectIds);
      if (subjects) {
        for (const s of subjects) {
          if (s.school_id !== data.schoolId) {
            return { ok: false, error: "Cannot assign a subject from another school." };
          }
        }
      }
    }

    const useTable = await teacherSubjectsTableExists();

    if (useTable) {
      // Delete existing assignments for this teacher in this school
      await sb
        .from("teacher_subjects")
        .delete()
        .eq("teacher_id", data.teacherUserId);

      // Insert new assignments
      if (data.subjectIds.length > 0) {
        const rows = data.subjectIds.map((sid) => ({
          teacher_id: data.teacherUserId,
          subject_id: sid,
          school_id: data.schoolId,
        }));
        const { error: insErr } = await sb.from("teacher_subjects").insert(rows);
        if (insErr) return { ok: false, error: insErr.message };
      }
    } else {
      // Fallback: app_metadata
      const { error } = await sb.auth.admin.updateUserById(data.teacherUserId, {
        app_metadata: { assigned_subjects: data.subjectIds },
      });
      if (error) return { ok: false, error: error.message };
    }

    return { ok: true };
  });

/* ------------------------------------------------------------------ */
/* Full unassignment                                                   */
/* ------------------------------------------------------------------ */

export const unassignTeacherServer = createServerFn({ method: "POST" })
  .validator(
    (input: { teacherUserId: string; schoolId: string }) => input,
  )
  .handler(async ({ data }): Promise<UnassignResult> => {
    const auth = await requireSchoolAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };

    const sb = svcClient();

    // 1. Clear class assignment
    const { error: clearError } = await sb
      .from("classes")
      .update({ teacher_id: null })
      .eq("teacher_id", data.teacherUserId)
      .eq("school_id", data.schoolId);
    if (clearError) return { ok: false, error: clearError.message };

    // 2. Clear subject assignments
    const useTable = await teacherSubjectsTableExists();
    if (useTable) {
      await sb
        .from("teacher_subjects")
        .delete()
        .eq("teacher_id", data.teacherUserId)
        .eq("school_id", data.schoolId);
    } else {
      await sb.auth.admin.updateUserById(data.teacherUserId, {
        app_metadata: { assigned_subjects: [] },
      });
    }

    return { ok: true };
  });

/* ------------------------------------------------------------------ */
/* Delete teacher entirely                                             */
/* ------------------------------------------------------------------ */

export const deleteTeacherServer = createServerFn({ method: "POST" })
  .validator(
    (input: { teacherUserId: string; schoolId: string }) => input,
  )
  .handler(async ({ data }): Promise<DeleteTeacherResult> => {
    const auth = await requireSchoolAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };

    const sb = svcClient();

    // 1. Clear class assignment
    await sb
      .from("classes")
      .update({ teacher_id: null })
      .eq("teacher_id", data.teacherUserId)
      .eq("school_id", data.schoolId);

    // 2. Clear subject assignments (table if available)
    const useTable = await teacherSubjectsTableExists();
    if (useTable) {
      await sb
        .from("teacher_subjects")
        .delete()
        .eq("teacher_id", data.teacherUserId)
        .eq("school_id", data.schoolId);
    }

    // 3. Delete user_roles row
    const { error: roleError } = await sb
      .from("user_roles")
      .delete()
      .eq("user_id", data.teacherUserId)
      .eq("school_id", data.schoolId);
    if (roleError) return { ok: false, error: `user_roles: ${roleError.message}` };

    // 4. Delete profiles row
    const { error: profileError } = await sb
      .from("profiles")
      .delete()
      .eq("id", data.teacherUserId);
    if (profileError) return { ok: false, error: `profiles: ${profileError.message}` };

    // 5. Delete auth user
    const { error: authError } = await sb.auth.admin.deleteUser(data.teacherUserId);
    if (authError) {
      if (!authError.message.includes("not found") && !authError.message.includes("User not found")) {
        return { ok: false, error: `auth: ${authError.message}` };
      }
    }

    return { ok: true };
  });

/* ------------------------------------------------------------------ */
/* Read teacher subjects                                               */
/* ------------------------------------------------------------------ */

export const getTeacherSubjectsServer = createServerFn({ method: "POST" })
  .validator((input: { userId: string }) => input)
  .handler(async ({ data }): Promise<TeacherSubjectsResult> => {
    const auth = await requireAuth();
    if (!auth.ok) throw new Error("Not allowed.");
    const sb = svcClient();
    const useTable = await teacherSubjectsTableExists();

    if (useTable) {
      const { data: rows, error } = await sb
        .from("teacher_subjects")
        .select("subject_id")
        .eq("teacher_id", data.userId);
      if (error) return { ok: false, error: error.message };
      return { ok: true, subjectIds: (rows ?? []).map((r: any) => r.subject_id) };
    } else {
      const { data: userData, error } = await sb.auth.admin.getUserById(data.userId);
      if (error) return { ok: false, error: error.message };
      const subjects = (userData?.user?.app_metadata?.["assigned_subjects"] as string[]) ?? [];
      return { ok: true, subjectIds: subjects };
    }
  });

/** Fetch assigned subjects for multiple teachers at once. */
export const getAllTeacherSubjectsServer = createServerFn({ method: "POST" })
  .validator((input: { userIds: string[]; schoolId?: string }) => input)
  .handler(async ({ data }): Promise<AllTeacherSubjectsResult> => {
    const auth = await requireAuth();
    if (!auth.ok) throw new Error("Not allowed.");
    const sb = svcClient();
    const useTable = await teacherSubjectsTableExists();

    if (useTable && data.schoolId) {
      // Single query — much more efficient than per-user
      const { data: rows, error } = await sb
        .from("teacher_subjects")
        .select("teacher_id, subject_id")
        .in("teacher_id", data.userIds)
        .eq("school_id", data.schoolId);
      if (error) return { ok: false, error: error.message };

      const result: Record<string, string[]> = {};
      for (const r of (rows ?? []) as any[]) {
        const tid = r.teacher_id as string;
        if (!result[tid]) result[tid] = [];
        result[tid].push(r.subject_id);
      }
      // Ensure all requested IDs have an entry
      for (const id of data.userIds) {
        if (!result[id]) result[id] = [];
      }
      return { ok: true, data: result };
    } else {
      // Fallback: per-user app_metadata
      const result: Record<string, string[]> = {};
      for (const userId of data.userIds) {
        const { data: userData } = await sb.auth.admin.getUserById(userId);
        const subjects = (userData?.user?.app_metadata?.["assigned_subjects"] as string[]) ?? [];
        result[userId] = subjects;
      }
      return { ok: true, data: result };
    }
  });

/* ------------------------------------------------------------------ */
/* Check if a teacher's auth account is orphaned                       */
/* ------------------------------------------------------------------ */

export const checkTeacherOrphanedServer = createServerFn({ method: "POST" })
  .validator((input: { teacherUserId: string; schoolId: string }) => input)
  .handler(async ({ data }): Promise<OrphanedTeacherResult> => {
    const auth = await requireSchoolAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };

    const sb = svcClient();
    const { data: userData, error } = await sb.auth.admin.getUserById(data.teacherUserId);

    // If we can't find the auth user, they're orphaned
    const orphaned = !!error || !userData?.user?.id;
    return { ok: true, orphaned, teacherId: data.teacherUserId };
  });

export type AllOrphanedResult =
  | { ok: true; data: Record<string, boolean> }
  | { ok: false; error: string };

/**
 * Batch check: verifies all teacher auth accounts in a single server call.
 * Replaces the per-teacher sequential loop that caused ~100s load times.
 */
export const checkAllTeachersOrphanedServer = createServerFn({ method: "POST" })
  .validator((input: { teacherUserIds: string[]; schoolId: string }) => input)
  .handler(async ({ data }): Promise<AllOrphanedResult> => {
    const auth = await requireSchoolAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };

    const sb = svcClient();

    // Check all teachers in parallel — each getUserById is independent
    const results = await Promise.all(
      data.teacherUserIds.map(async (userId) => {
        const { data: userData, error } = await sb.auth.admin.getUserById(userId);
        const orphaned = !!error || !userData?.user?.id;
        return [userId, orphaned] as [string, boolean];
      }),
    );

    const map: Record<string, boolean> = {};
    for (const [userId, orphaned] of results) {
      map[userId] = orphaned;
    }
    return { ok: true, data: map };
  });

/* ------------------------------------------------------------------ */
/* Cleanup orphaned teacher records (user_roles + profiles only)      */
/* ------------------------------------------------------------------ */

export const cleanupOrphanedTeacherServer = createServerFn({ method: "POST" })
  .validator((input: { teacherUserId: string; schoolId: string }) => input)
  .handler(async ({ data }): Promise<CleanupTeacherResult> => {
    const auth = await requireSchoolAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };

    const sb = svcClient();

    // Clear class assignment
    await sb
      .from("classes")
      .update({ teacher_id: null })
      .eq("teacher_id", data.teacherUserId)
      .eq("school_id", data.schoolId);

    // Clear subject assignments
    const useTable = await teacherSubjectsTableExists();
    if (useTable) {
      await sb
        .from("teacher_subjects")
        .delete()
        .eq("teacher_id", data.teacherUserId)
        .eq("school_id", data.schoolId);
    }

    // Delete user_roles row
    const { error: roleError } = await sb
      .from("user_roles")
      .delete()
      .eq("user_id", data.teacherUserId)
      .eq("school_id", data.schoolId);
    if (roleError) return { ok: false, error: `user_roles: ${roleError.message}` };

    // Delete profiles row
    const { error: profileError } = await sb
      .from("profiles")
      .delete()
      .eq("id", data.teacherUserId);
    if (profileError) return { ok: false, error: `profiles: ${profileError.message}` };

    return { ok: true };
  });

/* ------------------------------------------------------------------ */
/* Subject CRUD                                                        */
/* ------------------------------------------------------------------ */

export const createSubjectServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string; name: string; code: string }) => input)
  .handler(async ({ data }): Promise<CreateSubjectResult> => {
    const auth = await requireSchoolAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };

    const sb = svcClient();
    const { data: row, error } = await sb
      .from("subjects")
      .insert({
        school_id: data.schoolId,
        name: data.name.trim(),
        code: data.code.trim() || null,
      })
      .select("id, name, code")
      .single();
    if (error) return { ok: false, error: error.message };
    return { ok: true, subject: row };
  });

export const deleteSubjectServer = createServerFn({ method: "POST" })
  .validator((input: { subjectId: string; schoolId: string }) => input)
  .handler(async ({ data }): Promise<DeleteSubjectResult> => {
    const auth = await requireSchoolAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };

    const sb = svcClient();

    // Verify the subject belongs to this school
    const { data: subj } = await sb
      .from("subjects")
      .select("school_id")
      .eq("id", data.subjectId)
      .maybeSingle();
    if (!subj || subj.school_id !== data.schoolId) {
      return { ok: false, error: "Subject does not belong to this school." };
    }

    const { error } = await sb.from("subjects").delete().eq("id", data.subjectId);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  });
