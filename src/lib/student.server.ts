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
