/**
 * Server function for secure account deletion.
 *
 * SECURITY:
 *   - The user ID is derived from the authenticated Supabase session via
 *     requireAuth() — NEVER from client input.
 *   - Role is determined from the trusted user_roles table, not from the
 *     browser.
 *   - School-owned data (pupils, classes, invoices, payments, etc.) is
 *     PRESERVED. Only personal associations are removed.
 *   - The auth user is deleted via the Supabase Admin API (server-side),
 *     never from the browser.
 *   - Double-submit is handled: after the first call removes user_roles,
 *     a second requireAuth() fails ("No role assigned"), so the handler
 *     returns an auth error before touching anything.
 *
 * DELETION BEHAVIOUR BY ROLE:
 *   - Owner:        BLOCKED if sole owner (must transfer ownership first).
 *                   Otherwise: user_roles + profiles + auth user deleted.
 *   - Principal:    user_roles + profiles + auth user deleted.
 *   - Teacher:     user_roles + profiles + auth user deleted.
 *                   teacher_subjects cascade via ON DELETE CASCADE.
 *   - Finance:     user_roles + profiles + auth user deleted.
 *   - Parent:      pupils.parent_id set NULL (pupil records preserved),
 *                   then user_roles + profiles + auth user deleted.
 *   - Student:     pupils.student_user_id set NULL (pupil record preserved),
 *                   then user_roles + profiles + auth user deleted.
 *                   ai_conversations + ai_messages cascade via ON DELETE CASCADE.
 *   - Super Admin: super_admins row deleted, then user_roles + profiles +
 *                   auth user deleted.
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

export const deleteAccountServer = createServerFn({ method: "POST" }).handler(
  async (): Promise<{ ok: true } | { ok: false; error: string }> => {
    // 1. Authenticate — identity from session, never from client
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };

    const { userId, role, schoolId } = auth.user;
    const sb = svcClient();

    // 2. Owner pre-check: must not be the sole owner
    if (role === "owner" && schoolId) {
      const { count, error } = await sb
        .from("user_roles")
        .select("*", { count: "exact", head: true })
        .eq("school_id", schoolId)
        .eq("role", "owner");

      if (error) {
        console.error("[deleteAccount] owner count check failed:", error.message);
        return { ok: false, error: "Failed to verify ownership. Please try again." };
      }

      if ((count ?? 0) <= 1) {
        return {
          ok: false,
          error:
            "You are the only Owner of this school. Assign another Owner or contact support before deleting your account.",
        };
      }
    }

    // 3. Audit log (while we still have context — the auth user still exists
    //    so the actor FK is satisfied). The actor column has ON DELETE SET NULL,
    //    so it becomes NULL when the auth user is deleted at step 8; the userId
    //    is also stored in meta.deleted_user_id to preserve the audit trail.
    //    A logging failure must NOT block or abort the deletion.
    {
      const { error: auditErr } = await sb.from("audit_log").insert({
        actor: userId,
        school_id: schoolId,
        action: "account_deleted",
        entity: "user",
        entity_id: userId,
        meta: { role, deleted_user_id: userId },
      });
      if (auditErr) {
        console.error("[deleteAccount] audit_log insert failed:", auditErr.message);
      }
    }

    // 4. Preserve school data: NULL out personal references on pupils
    if (role === "parent") {
      const { error } = await sb
        .from("pupils")
        .update({ parent_id: null })
        .eq("parent_id", userId);
      if (error) {
        console.error("[deleteAccount] pupils.parent_id null failed:", error.message);
        return { ok: false, error: "Failed to update linked pupil records." };
      }
    }

    if (role === "student") {
      const { error } = await sb
        .from("pupils")
        .update({ student_user_id: null })
        .eq("student_user_id", userId);
      if (error) {
        console.error("[deleteAccount] pupils.student_user_id null failed:", error.message);
        return { ok: false, error: "Failed to update linked pupil records." };
      }
    }

    // 5. Super admin / admin: remove platform admin record
    if (role === "super_admin" || role === "admin") {
      const { error } = await sb.from("super_admins").delete().eq("user_id", userId);
      if (error) {
        console.error("[deleteAccount] super_admins delete failed:", error.message);
        return { ok: false, error: "Failed to remove admin record." };
      }
    }

    // 6. Delete user_roles (personal role association)
    const { error: roleErr } = await sb
      .from("user_roles")
      .delete()
      .eq("user_id", userId);
    if (roleErr) {
      console.error("[deleteAccount] user_roles delete failed:", roleErr.message);
      return { ok: false, error: "Failed to remove role. Your account was not deleted." };
    }

    // 7. Delete profile (personal)
    const { error: profileErr } = await sb
      .from("profiles")
      .delete()
      .eq("id", userId);
    if (profileErr) {
      console.error("[deleteAccount] profiles delete failed:", profileErr.message);
      return { ok: false, error: "Failed to remove profile. Please contact support." };
    }

    // 8. Delete auth user (irreversible — LAST step)
    //    Cascades: ai_conversations, ai_messages, teacher_subjects (all ON DELETE CASCADE)
    const { error: authErr } = await sb.auth.admin.deleteUser(userId);
    if (authErr) {
      console.error("[deleteAccount] auth user delete failed:", authErr.message);
      return {
        ok: false,
        error: "Failed to delete authentication account. Please contact support.",
      };
    }

    return { ok: true };
  },
);
