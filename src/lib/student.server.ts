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
import { requireAuth, requireVerifiedAuthUser } from "./auth-guard.server";
import { passwordEmail, sendSimpleEmail } from "./simple-email.server";
import { canonicalUrl } from "./url";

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
  /** The pupil's own email (usually Gmail). Their password link goes here. */
  studentEmail: string;
};

export type CreateStudentAccountResult =
  | { ok: true; userId: string; email: string; emailSent: boolean }
  | { ok: false; error: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type StaffCtx = { userId: string; role: string; schoolId: string; campusId: string | null };

/** Teachers, principals and owners of THIS school only. */
async function requireSchoolStaff(schoolId: string): Promise<{ ok: true; user: StaffCtx } | { ok: false; error: string }> {
  const auth = await requireAuth();
  if (!auth.ok) return { ok: false, error: auth.error };
  const u = auth.user;
  if (!u.schoolId || u.schoolId !== schoolId) return { ok: false, error: "You do not have access to this school." };
  if (!["teacher", "principal", "owner"].includes(u.role)) return { ok: false, error: "Not allowed." };
  return { ok: true, user: { userId: u.userId, role: u.role, schoolId: u.schoolId, campusId: u.campusId } };
}

/** Can this staff member manage this pupil? Teachers: only their own class. Principals: their campus. */
async function canManagePupil(sb: ReturnType<typeof svcClient>, user: StaffCtx, pupilId: string) {
  const { data: pupil } = await sb
    .from("pupils")
    .select("id, school_id, class_id, campus_id, first_name, last_name, admission_no, student_user_id, student_email")
    .eq("id", pupilId)
    .maybeSingle();
  if (!pupil || pupil.school_id !== user.schoolId) return null;
  if (user.role === "teacher") {
    const { data: cls } = await sb.from("classes").select("teacher_id").eq("id", pupil.class_id).maybeSingle();
    if (cls?.teacher_id !== user.userId) return null;
  } else if (user.role === "principal" && user.campusId && pupil.campus_id !== user.campusId) {
    return null;
  }
  return pupil;
}

async function sendPasswordLink(
  sb: ReturnType<typeof svcClient>,
  pupil: { first_name: string | null; admission_no: string | null; student_email: string | null },
  schoolId: string,
  kind: "welcome" | "reset",
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!pupil.student_email || !pupil.admission_no) return { ok: false, error: "This pupil has no email on file." };
  const { data: link, error } = await sb.auth.admin.generateLink({
    type: "recovery",
    email: syntheticEmailFor(pupil.admission_no),
    options: { redirectTo: canonicalUrl("/reset-password") },
  });
  const actionLink = (link as any)?.properties?.action_link as string | undefined;
  if (error || !actionLink) return { ok: false, error: "Could not create the password link." };
  const { data: school } = await sb.from("schools").select("name").eq("id", schoolId).maybeSingle();
  const mail = passwordEmail({ name: pupil.first_name ?? "there", schoolName: school?.name ?? "your school", link: actionLink, kind });
  return sendSimpleEmail({ to: pupil.student_email, ...mail });
}

/**
 * Creates the pupil's login. The pupil signs in with their Student ID; the
 * password is chosen by the pupil from a link sent to their own email. No
 * password is ever shown to, or set by, a teacher.
 */
export const createStudentAccountServer = createServerFn({ method: "POST" })
  .validator((input: CreateStudentAccountInput) => input)
  .handler(async ({ data }): Promise<CreateStudentAccountResult> => {
    const staff = await requireSchoolStaff(data.schoolId);
    if (!staff.ok) return staff;
    const email = data.studentEmail.trim().toLowerCase();
    if (!EMAIL_RE.test(email)) return { ok: false, error: "Enter the pupil's email address (for example their Gmail)." };

    const sb = svcClient();
    const pupil = await canManagePupil(sb, staff.user, data.pupilId);
    if (!pupil) return { ok: false, error: "You can only add accounts for pupils in your own class." };

    const subState = await evaluateSubscriptionState(data.schoolId);
    if (subState.ok && !subState.canUseApp) {
      return { ok: false, error: "Cannot create student accounts — subscription is suspended. Pay to restore access." };
    }

    const loginEmail = syntheticEmailFor(pupil.admission_no ?? data.admissionNo);
    const fullName = `${pupil.first_name ?? ""} ${pupil.last_name ?? ""}`.trim();

    // Random password nobody knows; the pupil sets their own from the emailed link.
    const { data: userData, error: createError } = await sb.auth.admin.createUser({
      email: loginEmail,
      password: crypto.randomUUID() + crypto.randomUUID(),
      email_confirm: true,
      user_metadata: { full_name: fullName, role: "student", school_id: data.schoolId, admission_no: pupil.admission_no },
    });
    const user = userData?.user;
    if (createError || !user) {
      if (createError && /already|registered|exists/i.test(createError.message)) {
        return { ok: false, error: "A student account already exists for this Student ID." };
      }
      return { ok: false, error: createError?.message ?? "Failed to create student account." };
    }

    await sb.from("pupils").update({ student_user_id: user.id, student_email: email }).eq("id", pupil.id);

    const { data: updated } = await sb
      .from("user_roles")
      .update({ school_id: data.schoolId })
      .eq("user_id", user.id)
      .eq("role", "student")
      .select();
    if (!updated || updated.length === 0) {
      await sb.from("user_roles").insert({ user_id: user.id, role: "student", school_id: data.schoolId });
    }

    const { error: profileError } = await sb
      .from("profiles")
      .upsert({ id: user.id, full_name: fullName, email: loginEmail, school_id: data.schoolId }, { onConflict: "id" });
    if (profileError) {
      await sb.from("profiles").update({ full_name: fullName, school_id: data.schoolId }).eq("id", user.id);
    }

    const sent = await sendPasswordLink(sb, { first_name: pupil.first_name, admission_no: pupil.admission_no, student_email: email }, data.schoolId, "welcome");
    return { ok: true, userId: user.id, email, emailSent: sent.ok };
  });

/** Adds or corrects the email of a pupil who was created without one. */
export const setPupilEmailServer = createServerFn({ method: "POST" })
  .validator((input: { pupilId: string; schoolId: string; email: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const staff = await requireSchoolStaff(data.schoolId);
    if (!staff.ok) return staff;
    const email = data.email.trim().toLowerCase();
    if (!EMAIL_RE.test(email)) return { ok: false, error: "Enter a valid email address." };
    const sb = svcClient();
    const pupil = await canManagePupil(sb, staff.user, data.pupilId);
    if (!pupil) return { ok: false, error: "Pupil not found in your class." };
    const { error } = await sb.from("pupils").update({ student_email: email }).eq("id", pupil.id);
    return error ? { ok: false, error: error.message } : { ok: true };
  });

/* ------------------------------------------------------------------ */
/* Password reset: pupil asks, teacher approves, link goes to the pupil */
/* ------------------------------------------------------------------ */

/** Public: a pupil who lost their password reports it. Always answers the same way. */
export const requestStudentResetServer = createServerFn({ method: "POST" })
  .validator((input: { studentId: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true }> => {
    const id = data.studentId.trim().toUpperCase();
    if (id.length < 5 || id.length > 40) return { ok: true };
    const sb = svcClient();
    const { data: pupil } = await sb.from("pupils").select("id, school_id, student_user_id").eq("admission_no", id).maybeSingle();
    if (pupil?.student_user_id) {
      const { data: pending } = await sb
        .from("password_reset_requests")
        .select("id")
        .eq("pupil_id", pupil.id)
        .eq("status", "pending")
        .limit(1);
      if (!pending?.length) {
        await sb.from("password_reset_requests").insert({ school_id: pupil.school_id, pupil_id: pupil.id });
      }
    }
    return { ok: true };
  });

export type ResetRequestRow = { id: string; pupilId: string; name: string; admissionNo: string; createdAt: string; hasEmail: boolean };

export const listResetRequestsServer = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ ok: true; requests: ResetRequestRow[] } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const u = auth.user;
    if (!u.schoolId || !["teacher", "principal", "owner"].includes(u.role)) return { ok: false, error: "Not allowed." };
    const sb = svcClient();
    const staff: StaffCtx = { userId: u.userId, role: u.role, schoolId: u.schoolId, campusId: u.campusId };
    const { data: reqs } = await sb
      .from("password_reset_requests")
      .select("id, pupil_id, created_at")
      .eq("school_id", u.schoolId)
      .eq("status", "pending")
      .order("created_at", { ascending: true })
      .limit(100);
    const out: ResetRequestRow[] = [];
    for (const r of reqs ?? []) {
      const pupil = await canManagePupil(sb, staff, r.pupil_id);
      if (!pupil) continue;
      out.push({
        id: r.id,
        pupilId: pupil.id,
        name: `${pupil.first_name ?? ""} ${pupil.last_name ?? ""}`.trim(),
        admissionNo: pupil.admission_no ?? "",
        createdAt: r.created_at,
        hasEmail: !!pupil.student_email,
      });
    }
    return { ok: true, requests: out };
  },
);

export const decideResetRequestServer = createServerFn({ method: "POST" })
  .validator((input: { requestId: string; approve: boolean }) => input)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const u = auth.user;
    if (!u.schoolId || !["teacher", "principal", "owner"].includes(u.role)) return { ok: false, error: "Not allowed." };
    const sb = svcClient();
    const staff: StaffCtx = { userId: u.userId, role: u.role, schoolId: u.schoolId, campusId: u.campusId };
    const { data: req } = await sb
      .from("password_reset_requests")
      .select("id, pupil_id, school_id, status")
      .eq("id", data.requestId)
      .maybeSingle();
    if (!req || req.school_id !== u.schoolId || req.status !== "pending") return { ok: false, error: "Request not found." };
    const pupil = await canManagePupil(sb, staff, req.pupil_id);
    if (!pupil) return { ok: false, error: "This pupil is not in your class." };

    if (data.approve) {
      if (!pupil.student_email) return { ok: false, error: "Add this pupil's email first, then approve." };
      const sent = await sendPasswordLink(sb, pupil, u.schoolId, "reset");
      if (!sent.ok) return sent;
    }
    await sb
      .from("password_reset_requests")
      .update({ status: data.approve ? "approved" : "declined", decided_by: u.userId, decided_at: new Date().toISOString() })
      .eq("id", req.id);
    return { ok: true };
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
    data = { ...data, email: (data.email ?? "").trim().toLowerCase(), name: (data.name ?? "").trim() };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email) || data.email.length > 200)
      return { ok: false, error: "Enter a valid email address." };
    if (typeof data.password !== "string" || data.password.length < 8 || data.password.length > 128)
      return { ok: false, error: "Password must be at least 8 characters." };
    if (!data.name || data.name.length > 120) return { ok: false, error: "Enter your name." };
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
  .handler(async ({ data: input }): Promise<LinkPupilResult> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    // A parent can only link a child to their OWN account.
    const data = { ...input, parentId: auth.user.userId };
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
