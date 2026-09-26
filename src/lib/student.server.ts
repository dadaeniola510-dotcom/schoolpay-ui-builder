/**
 * Server functions for student and parent account creation.
 *
 * Both use the Supabase service role key (via createUser with email_confirm: true)
 * so accounts are immediately usable — no confirmation email is sent, avoiding
 * Supabase's email rate limit entirely.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import {
  syntheticEmailFor,
  generatePassword,
} from "./student-utils";
import { evaluateSubscriptionState } from "./subscription-lifecycle.server";
import { requireVerifiedAuthUser } from "./auth-guard.server";

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

/* ------------------------------------------------------------------ */
/* Student account creation                                           */
/* ------------------------------------------------------------------ */

export type CreateStudentAccountInput = {
  pupilId: string;
  admissionNo: string;
  firstName: string;
  lastName: string;
  schoolId: string;
};

export type CreateStudentAccountResult =
  | { ok: true; userId: string; password: string; email: string }
  | { ok: false; error: string };

/**
 * Creates a Supabase auth account for a student using a synthetic email
 * derived from their Student ID. Sets an auto-generated password (shown
 * once to the teacher). Populates pupils.student_user_id and assigns the
 * student role in user_roles with the correct school_id.
 */
export const createStudentAccountServer = createServerFn({ method: "POST" })
  .validator((input: CreateStudentAccountInput) => input)
  .handler(async ({ data }): Promise<CreateStudentAccountResult> => {
    const sb = svcClient();

    // Block student account creation if the school's subscription is suspended
    const subState = await evaluateSubscriptionState(data.schoolId);
    if (subState.ok && !subState.canUseApp) {
      return { ok: false, error: "Cannot create student accounts — subscription is suspended. Pay to restore access." };
    }

    const email = syntheticEmailFor(data.admissionNo);
    const password = generatePassword();
    const fullName = `${data.firstName} ${data.lastName}`.trim();

    // 1. Create auth user (auto-confirmed, no email sent)
    const { data: userData, error: createError } = await sb.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        role: "student",
        school_id: data.schoolId,
        admission_no: data.admissionNo,
      },
    });
    const user = userData?.user;

    if (createError || !user) {
      if (createError) {
        if (
          createError.message.includes("already been registered") ||
          createError.message.includes("already exists") ||
          createError.message.includes("User already registered")
        ) {
          return {
            ok: false,
            error: "A student account already exists for this Student ID.",
          };
        }
        return { ok: false, error: createError.message };
      }
      return { ok: false, error: "Failed to create student account." };
    }

    // 2. Link the pupil record to the auth user
    await sb
      .from("pupils")
      .update({ student_user_id: user.id })
      .eq("id", data.pupilId);

    // 3. Assign student role (UPDATE trigger-created rows, then INSERT if none)
    const { data: updated } = await sb
      .from("user_roles")
      .update({ school_id: data.schoolId })
      .eq("user_id", user.id)
      .eq("role", "student")
      .select();
    if (!updated || updated.length === 0) {
      await sb.from("user_roles").insert({
        user_id: user.id,
        role: "student",
        school_id: data.schoolId,
      });
    }

    // 4. Upsert profile
    const { error: profileError } = await sb
      .from("profiles")
      .upsert(
        { id: user.id, full_name: fullName, email, school_id: data.schoolId },
        { onConflict: "id" },
      );
    if (profileError) {
      await sb
        .from("profiles")
        .update({ full_name: fullName, school_id: data.schoolId })
        .eq("id", user.id);
    }

    return { ok: true, userId: user.id, password, email };
  });

/* ------------------------------------------------------------------ */
/* Reset student password                                             */
/* ------------------------------------------------------------------ */

export type ResetStudentPasswordInput = {
  pupilId: string;
  schoolId: string;
};

export type ResetStudentPasswordResult =
  | { ok: true; password: string }
  | { ok: false; error: string };

/**
 * Resets a student's login password by looking up the pupil's
 * student_user_id, generating a new password (same pattern as initial
 * creation), and updating the auth user. The new password is returned
 * once for the teacher to relay to the student.
 */
export const resetStudentPasswordServer = createServerFn({ method: "POST" })
  .validator((input: ResetStudentPasswordInput) => input)
  .handler(async ({ data }): Promise<ResetStudentPasswordResult> => {
    const sb = svcClient();

    // Look up the pupil to get their student_user_id
    const { data: pupil, error: pupilError } = await sb
      .from("pupils")
      .select("id, student_user_id, first_name, last_name")
      .eq("id", data.pupilId)
      .maybeSingle();

    if (pupilError) return { ok: false, error: pupilError.message };
    if (!pupil) return { ok: false, error: "Pupil not found." };
    if (!pupil.student_user_id) {
      return { ok: false, error: "This pupil doesn't have a student account yet. Add them first to create one." };
    }

    const password = generatePassword();

    const { error: updateError } = await sb.auth.admin.updateUserById(
      pupil.student_user_id,
      { password },
    );

    if (updateError) return { ok: false, error: updateError.message };

    return { ok: true, password };
  });

/* ------------------------------------------------------------------ */
/* Parent signup (auto-confirmed, no email)                            */
/* ------------------------------------------------------------------ */

export type SignUpParentInput = {
  name: string;
  email: string;
  password: string;
};

export type SignUpParentResult =
  | { ok: true; userId: string }
  | { ok: false; error: string };

/**
 * Creates a parent auth account auto-confirmed (no confirmation email).
 * Parents link to their child via the Student ID — the real gatekeeping
 * happens there, not at signup.
 */
export const signUpParentServer = createServerFn({ method: "POST" })
  .validator((input: SignUpParentInput) => input)
  .handler(async ({ data }): Promise<SignUpParentResult> => {
    const sb = svcClient();

    const { data: userData, error: createError } = await sb.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { full_name: data.name, role: "parent" },
    });
    const user = userData?.user;

    if (createError || !user) {
      if (createError) {
        if (
          createError.message.includes("already been registered") ||
          createError.message.includes("already exists") ||
          createError.message.includes("User already registered")
        ) {
          return {
            ok: false,
            error: "An account with this email already exists. Try signing in instead.",
          };
        }
        return { ok: false, error: createError.message };
      }
      return { ok: false, error: "Failed to create user account." };
    }

    // Assign parent role (UPDATE trigger-created rows, then INSERT if none)
    const { data: updated } = await sb
      .from("user_roles")
      .update({ school_id: null })
      .eq("user_id", user.id)
      .eq("role", "parent")
      .select();
    if (!updated || updated.length === 0) {
      await sb.from("user_roles").insert({
        user_id: user.id,
        role: "parent",
        school_id: null,
      });
    }

    // Upsert profile
    const { error: profileError } = await sb
      .from("profiles")
      .upsert(
        { id: user.id, full_name: data.name, email: data.email },
        { onConflict: "id" },
      );
    if (profileError) {
      await sb
        .from("profiles")
        .update({ full_name: data.name })
        .eq("id", user.id);
    }

    return { ok: true, userId: user.id };
  });

/* ------------------------------------------------------------------ */
/* Complete parent signup after email verification                    */
/* ------------------------------------------------------------------ */

export type CompleteParentSignupInput = {
  name?: string;
};

export type CompleteParentSignupResult =
  | { ok: true }
  | { ok: false; error: string };

/**
 * Writes the parent role + profile after the user's email has been
 * verified via Supabase Auth OTP (type "email").
 *
 * SECURITY: The authenticated user's identity (id, email) is derived
 * from the trusted Supabase Auth session via requireVerifiedAuthUser(),
 * NOT from client-supplied values.  The server independently verifies
 * that email_confirmed_at is non-null.  The role is hardcoded to
 * "parent" — the client cannot escalate.  Existing non-parent roles
 * are never overwritten or removed.
 */
export const completeParentSignupServer = createServerFn({ method: "POST" })
  .validator((input: CompleteParentSignupInput) => input)
  .handler(async ({ data }): Promise<CompleteParentSignupResult> => {
    // Authenticate via the trusted Supabase Auth session — NEVER trust
    // client-supplied userId or email.
    const auth = await requireVerifiedAuthUser();
    if (!auth.ok) return { ok: false, error: auth.error };

    const userId = auth.user.id;
    const email = auth.user.email;
    const fullName =
      (auth.user.user_metadata?.["full_name"] as string) ||
      data.name ||
      email;

    const sb = svcClient();

    // Check existing roles — do not convert staff accounts into parent.
    const { data: existingRoles } = await sb
      .from("user_roles")
      .select("role")
      .eq("user_id", userId);
    const roles = existingRoles ?? [];
    const hasParentRole = roles.some((r: { role: string }) => r.role === "parent");
    const hasNonParentRole = roles.some((r: { role: string }) => r.role !== "parent");

    if (hasNonParentRole) {
      return { ok: false, error: "This account is already associated with a different role." };
    }

    // Idempotent — only insert the parent role if it doesn't already exist.
    if (!hasParentRole) {
      await sb.from("user_roles").insert({
        user_id: userId,
        role: "parent",
        school_id: null,
      });
    }

    // Upsert profile using the verified user's email (not client input).
    const { error: profileError } = await sb
      .from("profiles")
      .upsert(
        { id: userId, full_name: fullName, email },
        { onConflict: "id" },
      );
    if (profileError) {
      await sb
        .from("profiles")
        .update({ full_name: fullName })
        .eq("id", userId);
    }

    return { ok: true };
  });

/* ------------------------------------------------------------------ */
/* Link pupil to parent (service role, bypasses RLS)                  */
/* ------------------------------------------------------------------ */

export type LinkPupilInput = {
  admissionNo: string;
  parentId: string;
};

export type LinkPupilResult =
  | { ok: true; pupil: { id: string; first_name: string | null; last_name: string | null; admission_no: string | null } }
  | { ok: false; error: string };

/**
 * Links a pupil to a parent account by admission number.
 * Uses the service role key so the UPDATE bypasses RLS — parent users
 * cannot update pupil records directly from the browser client.
 */
export const linkPupilToParentServer = createServerFn({ method: "POST" })
  .validator((input: LinkPupilInput) => input)
  .handler(async ({ data }): Promise<LinkPupilResult> => {
    const sb = svcClient();

    const { data: pupil, error: findError } = await sb
      .from("pupils")
      .select("id, first_name, last_name, admission_no, parent_id")
      .eq("admission_no", data.admissionNo.trim())
      .maybeSingle();
    if (findError) return { ok: false, error: findError.message };
    if (!pupil) return { ok: false, error: "No pupil matches that Student ID." };

    // Check if already linked to a different parent
    if (pupil.parent_id && pupil.parent_id !== data.parentId) {
      return {
        ok: false,
        error: "This pupil is already linked to another parent account.",
      };
    }

    const { error: updateError } = await sb
      .from("pupils")
      .update({ parent_id: data.parentId })
      .eq("id", pupil.id);
    if (updateError) return { ok: false, error: updateError.message };

    return {
      ok: true,
      pupil: {
        id: pupil.id,
        first_name: pupil.first_name,
        last_name: pupil.last_name,
        admission_no: pupil.admission_no,
      },
    };
  });
