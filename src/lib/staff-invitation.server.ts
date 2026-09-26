/**
 * Server functions for staff invitations with email ownership verification.
 *
 * Flow:
 *   1. Owner/Principal creates an invitation (createStaffInvitationServer)
 *   2. Staff visits the invite link → validateInviteCodeServer shows details
 *   3. Staff signs up with sb.auth.signUp() → Supabase sends 8-digit OTP
 *   4. Staff enters OTP → verifyOtp({ type: "email" })
 *   5. completeStaffInviteServer validates + applies the role from the
 *      invitation record (NOT from the browser)
 *
 * SECURITY:
 *   - Role, school_id, campus_id come from the staff_invitations record,
 *     never from client input or user_metadata.
 *   - The authenticated user's email must match the invitation email.
 *   - email_confirmed_at is independently verified via requireVerifiedAuthUser().
 *   - Invitations cannot be replayed (status → "used").
 *   - Expired/revoked invitations are rejected.
 *   - Existing staff accounts cannot be converted to a different role.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireAuth, requireVerifiedAuthUser } from "./auth-guard.server";
import { sendStaffInvitationEmail } from "./invitation-email.server";

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

/** 7-day invitation expiry. */
const INVITE_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000;

/** Valid staff roles the browser may request (mapped to DB values internally). */
const VALID_STAFF_ROLES = ["teacher", "principal", "finance_staff"] as const;
type StaffRole = (typeof VALID_STAFF_ROLES)[number];

/** Generate a unique invite code with a role prefix. */
function generateInviteCode(role: StaffRole): string {
  const prefix = role === "teacher" ? "TCH" : role === "finance_staff" ? "FIN" : "PRN";
  const seg = () =>
    Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, "X");
  return `${prefix}-${seg()}-${seg()}`;
}

/** Maps a client-facing role to the DB role value. */
function toDbRole(role: StaffRole): string {
  return role === "finance_staff" ? "finance" : role;
}

/** Maps a DB role value to the client-facing role. */
function fromDbRole(role: string): StaffRole {
  return role === "finance" ? "finance_staff" : (role as StaffRole);
}

/* ------------------------------------------------------------------ */
/* Create staff invitation (Owner / Principal only)                   */
/* ------------------------------------------------------------------ */

export type CreateStaffInvitationInput = {
  email: string;
  fullName: string;
  role: StaffRole;
  campusId?: string | null;
};

export type CreateStaffInvitationResult =
  | { ok: true; inviteCode: string }
  | { ok: false; error: string };

export const createStaffInvitationServer = createServerFn({ method: "POST" })
  .validator((input: CreateStaffInvitationInput) => input)
  .handler(async ({ data }): Promise<CreateStaffInvitationResult> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };

    // Only owners and principals can create invitations.
    if (!["owner", "principal"].includes(auth.user.role)) {
      return { ok: false, error: "Only owners and principals can create staff invitations." };
    }

    // School ID comes from the trusted auth session, never from the client.
    const schoolId = auth.user.schoolId;
    if (!schoolId) return { ok: false, error: "No school associated with your account." };

    // Validate input
    const email = data.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { ok: false, error: "Enter a valid email address." };
    }
    if (!data.fullName.trim()) {
      return { ok: false, error: "Enter the staff member's full name." };
    }

    const sb = svcClient();

    // Validate that the supplied campusId belongs to the caller's school.
    // Never trust a client-provided campusId — a crafted request could
    // otherwise scope a staff member to another school's campus.
    if (data.campusId) {
      const { data: campus, error: campusError } = await sb
        .from("campuses")
        .select("id")
        .eq("id", data.campusId)
        .eq("school_id", schoolId)
        .maybeSingle();
      if (campusError || !campus) {
        return { ok: false, error: "The selected campus does not belong to your school." };
      }
    }

    const dbRole = toDbRole(data.role);
    const code = generateInviteCode(data.role);

    const { error: insertError } = await sb.from("staff_invitations").insert({
      school_id: schoolId,
      campus_id: data.campusId ?? null,
      email,
      full_name: data.fullName.trim(),
      role: dbRole,
      invite_code: code,
      status: "pending",
      created_by: auth.user.userId,
      expires_at: new Date(Date.now() + INVITE_EXPIRY_MS).toISOString(),
    });

    if (insertError) {
      return { ok: false, error: insertError.message };
    }

    // ── Send the invitation email via Resend API ──────────────────────
    // The invitation record is created, but the email MUST succeed for us
    // to report success.  A failed email is surfaced as an error so the UI
    // never shows "Invite link generated" when no email was actually sent.
    const { data: schoolRow } = await sb
      .from("schools")
      .select("name")
      .eq("id", schoolId)
      .maybeSingle();

    const emailResult = await sendStaffInvitationEmail({
      recipientEmail: email,
      recipientName: data.fullName.trim(),
      role: data.role,
      schoolName: schoolRow?.name ?? "your school",
      inviteCode: code,
      schoolId,
    });

    if (!emailResult.ok) {
      // The invitation record exists (can be retried / link shared manually)
      // but we report failure so the user knows no email was sent.
      console.error(
        "[staff-invitation] Invitation created for",
        email,
        "but email failed:",
        emailResult.error,
      );
      return {
        ok: false,
        error: `Invitation created but email was NOT sent: ${emailResult.error}`,
      };
    }

    console.log(
      "[staff-invitation] Invitation created + email sent to",
      email,
      "(Resend id:",
      emailResult.messageId + ")",
    );

    return { ok: true, inviteCode: code };
  });

/* ------------------------------------------------------------------ */
/* Validate invite code (public — no auth required)                   */
/* ------------------------------------------------------------------ */

export type ValidateInviteCodeInput = {
  inviteCode: string;
};

export type ValidateInviteCodeResult =
  | {
      ok: true;
      email: string;
      fullName: string;
      role: StaffRole;
      schoolName: string;
    }
  | { ok: false; error: string };

export const validateInviteCodeServer = createServerFn({ method: "POST" })
  .validator((input: ValidateInviteCodeInput) => input)
  .handler(async ({ data }): Promise<ValidateInviteCodeResult> => {
    const sb = svcClient();
    const code = data.inviteCode.trim().toUpperCase();

    const { data: invite, error } = await sb
      .from("staff_invitations")
      .select("email, full_name, role, status, expires_at, school_id")
      .eq("invite_code", code)
      .maybeSingle();

    if (error || !invite) {
      return { ok: false, error: "Invalid invitation code. Please ask your school for a new invite link." };
    }

    if (invite.status === "used") {
      return { ok: false, error: "This invitation has already been used." };
    }
    if (invite.status === "revoked") {
      return { ok: false, error: "This invitation has been revoked." };
    }
    if (new Date(invite.expires_at) < new Date()) {
      return { ok: false, error: "This invitation has expired. Please ask your school for a new invite link." };
    }

    const { data: school } = await sb
      .from("schools")
      .select("name")
      .eq("id", invite.school_id)
      .maybeSingle();

    return {
      ok: true,
      email: invite.email,
      fullName: invite.full_name,
      role: fromDbRole(invite.role),
      schoolName: school?.name ?? "Your school",
    };
  });

/* ------------------------------------------------------------------ */
/* Complete staff invitation (after OTP verification)                 */
/* ------------------------------------------------------------------ */

export type CompleteStaffInviteInput = {
  inviteCode: string;
};

export type CompleteStaffInviteResult =
  | { ok: true; role: StaffRole }
  | { ok: false; error: string };

export const completeStaffInviteServer = createServerFn({ method: "POST" })
  .validator((input: CompleteStaffInviteInput) => input)
  .handler(async ({ data }): Promise<CompleteStaffInviteResult> => {
    // 1. Verify the caller's Supabase Auth session AND that their email
    //    has been confirmed.  Identity comes from the trusted session,
    //    never from client input.
    const auth = await requireVerifiedAuthUser();
    if (!auth.ok) return { ok: false, error: auth.error };

    const userId = auth.user.id;
    const email = (auth.user.email ?? "").toLowerCase();

    const sb = svcClient();

    // 2. Look up the invitation.  Prefer the invite code (from the URL);
    //    fall back to email-based lookup (for users who returned without
    //    the code in the URL).  Either way, the email is validated in
    //    step 4 below.
    let invite: any = null;
    const code = data.inviteCode?.trim().toUpperCase();

    if (code) {
      const { data: byCode, error: inviteError } = await sb
        .from("staff_invitations")
        .select("*")
        .eq("invite_code", code)
        .maybeSingle();
      if (inviteError) return { ok: false, error: "Invalid invitation code." };
      invite = byCode;
    }

    if (!invite) {
      // Fallback: look up the most recent pending invitation for this email.
      const { data: byEmail, error: emailError } = await sb
        .from("staff_invitations")
        .select("*")
        .eq("email", email)
        .eq("status", "pending")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (emailError || !byEmail) {
        return { ok: false, error: "No pending invitation found for your email. Please ask your school for a new invite link." };
      }
      invite = byEmail;
    }

    // 3. Validate invitation status.
    if (invite.status === "used") {
      return { ok: false, error: "This invitation has already been used." };
    }
    if (invite.status === "revoked") {
      return { ok: false, error: "This invitation has been revoked." };
    }
    if (new Date(invite.expires_at) < new Date()) {
      return { ok: false, error: "This invitation has expired." };
    }

    // 4. The authenticated user's email MUST match the invitation email.
    //    This prevents someone from using a different email to accept
    //    an invitation that was sent to someone else.
    if (invite.email.toLowerCase() !== email) {
      return { ok: false, error: "The email address does not match this invitation." };
    }

    // 5. Prevent converting an existing staff account into another role.
    const { data: existingRoles } = await sb
      .from("user_roles")
      .select("role")
      .eq("user_id", userId);
    const roles = existingRoles ?? [];
    const hasNonParentRole = roles.some((r: { role: string }) => r.role !== "parent");
    if (hasNonParentRole) {
      return { ok: false, error: "This account is already associated with a different role." };
    }

    // 6. Atomically claim the invitation (conditional on pending status).
    //    This prevents replay / concurrent redemption at the DB operation
    //    level — only one request can transition status from "pending" to
    //    "used".  If 0 rows are affected, another request already claimed it.
    const { data: claimed, error: claimError } = await sb
      .from("staff_invitations")
      .update({
        status: "used",
        used_at: new Date().toISOString(),
        used_by: userId,
      })
      .eq("id", invite.id)
      .eq("status", "pending")
      .select("id");
    if (claimError || !claimed || claimed.length === 0) {
      return { ok: false, error: "This invitation has already been used." };
    }

    // 7. Apply the role from the INVITATION record — never from the browser
    //    or user_metadata.  School ID and campus ID also come from the
    //    invitation.
    const dbRole = invite.role; // already in DB format
    const schoolId = invite.school_id;
    const campusId = invite.campus_id;
    const fullName = invite.full_name;

    // Update trigger-created row or insert new one.
    const { data: updated } = await sb
      .from("user_roles")
      .update({ school_id: schoolId, campus_id: campusId })
      .eq("user_id", userId)
      .eq("role", dbRole)
      .select();
    if (!updated || updated.length === 0) {
      await sb.from("user_roles").insert({
        user_id: userId,
        role: dbRole,
        school_id: schoolId,
        campus_id: campusId,
      });
    }

    // Upsert profile (service role bypasses RLS).
    const { error: profileError } = await sb
      .from("profiles")
      .upsert(
        { id: userId, full_name: fullName, email: auth.user.email, school_id: schoolId },
        { onConflict: "id" },
      );
    if (profileError) {
      await sb
        .from("profiles")
        .update({ full_name: fullName, school_id: schoolId })
        .eq("id", userId);
    }

    return { ok: true, role: fromDbRole(dbRole) };
  });
