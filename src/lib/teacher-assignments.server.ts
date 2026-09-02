/**
 * Server functions for teacher class/subject assignments and account deletion.
 *
 * Class assignment uses the existing `classes.teacher_id` column.
 * Subject assignment uses auth user `app_metadata.assigned_subjects` (array of
 * subject UUIDs), since no dedicated join table can be created via the REST API.
 * All privileged operations use the Supabase service role key (bypasses RLS).
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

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

/* ------------------------------------------------------------------ */
/* Class assignment                                                    */
/* ------------------------------------------------------------------ */

export const assignTeacherClassServer = createServerFn({ method: "POST" })
  .validator(
    (input: { teacherUserId: string; classId: string | null; schoolId: string }) => input,
  )
  .handler(async ({ data }): Promise<AssignClassResult> => {
    const sb = svcClient();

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
/* Subject assignment (via app_metadata)                              */
/* ------------------------------------------------------------------ */

export const assignTeacherSubjectsServer = createServerFn({ method: "POST" })
  .validator(
    (input: { teacherUserId: string; subjectIds: string[] }) => input,
  )
  .handler(async ({ data }): Promise<AssignSubjectsResult> => {
    const sb = svcClient();

    const { error } = await sb.auth.admin.updateUserById(data.teacherUserId, {
      app_metadata: { assigned_subjects: data.subjectIds },
    });
    if (error) return { ok: false, error: error.message };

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
    const sb = svcClient();

    // 1. Clear class assignment
    const { error: clearError } = await sb
      .from("classes")
      .update({ teacher_id: null })
      .eq("teacher_id", data.teacherUserId)
      .eq("school_id", data.schoolId);
    if (clearError) return { ok: false, error: clearError.message };

    // 2. Clear subject assignments
    const { error: metaError } = await sb.auth.admin.updateUserById(
      data.teacherUserId,
      { app_metadata: { assigned_subjects: [] } },
    );
    if (metaError) return { ok: false, error: metaError.message };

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
    const sb = svcClient();

    // 1. Clear class assignment
    await sb
      .from("classes")
      .update({ teacher_id: null })
      .eq("teacher_id", data.teacherUserId)
      .eq("school_id", data.schoolId);

    // 2. Delete user_roles row
    const { error: roleError } = await sb
      .from("user_roles")
      .delete()
      .eq("user_id", data.teacherUserId)
      .eq("school_id", data.schoolId);
    if (roleError) return { ok: false, error: `user_roles: ${roleError.message}` };

    // 3. Delete profiles row
    const { error: profileError } = await sb
      .from("profiles")
      .delete()
      .eq("id", data.teacherUserId);
    if (profileError) return { ok: false, error: `profiles: ${profileError.message}` };

    // 4. Delete auth user (this is the root — profiles/user_roles may have
    //    been cascade-deleted already, but we delete explicitly above to
    //    catch FK issues and report which step failed)
    const { error: authError } = await sb.auth.admin.deleteUser(data.teacherUserId);
    if (authError) {
      // If the auth user is already gone, that's fine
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
    const sb = svcClient();
    const { data: userData, error } = await sb.auth.admin.getUserById(data.userId);
    if (error) return { ok: false, error: error.message };
    const subjects = (userData?.user?.app_metadata?.["assigned_subjects"] as string[]) ?? [];
    return { ok: true, subjectIds: subjects };
  });

/** Fetch assigned subjects for multiple teachers at once. */
export const getAllTeacherSubjectsServer = createServerFn({ method: "POST" })
  .validator((input: { userIds: string[] }) => input)
  .handler(async ({ data }): Promise<AllTeacherSubjectsResult> => {
    const sb = svcClient();
    const result: Record<string, string[]> = {};

    for (const userId of data.userIds) {
      const { data: userData } = await sb.auth.admin.getUserById(userId);
      const subjects = (userData?.user?.app_metadata?.["assigned_subjects"] as string[]) ?? [];
      result[userId] = subjects;
    }

    return { ok: true, data: result };
  });

/* ------------------------------------------------------------------ */
/* Subject CRUD                                                        */
/* ------------------------------------------------------------------ */

export const createSubjectServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string; name: string; code: string }) => input)
  .handler(async ({ data }): Promise<CreateSubjectResult> => {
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
  .validator((input: { subjectId: string }) => input)
  .handler(async ({ data }): Promise<DeleteSubjectResult> => {
    const sb = svcClient();
    const { error } = await sb.from("subjects").delete().eq("id", data.subjectId);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  });
