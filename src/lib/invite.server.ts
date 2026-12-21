/**
 * Server function for sending principal invite emails.
 *
 * Uses Supabase's built-in `auth.admin.inviteUserByEmail()` — this both
 * creates the auth user (without a password) and sends an invite email via
 * Supabase's default email sender. No third-party email provider needed.
 *
 * When the principal clicks the email link, Supabase verifies the invite
 * and redirects to our /accept-invite page. The Supabase client
 * (detectSessionInUrl: true) establishes a session, and the accept-invite
 * page detects it and shows a "set your password" form.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { requireAuth } from "./auth-guard.server";

export type SendPrincipalInviteInput = {
  principalName: string;
  principalEmail: string;
  schoolId: string;
  /** Full URL the principal lands on after clicking the email link. */
  inviteLink: string;
  /** Campus to scope the principal to. null = school-wide (all campuses). */
  campusId?: string | null;
};

export type SendPrincipalInviteResult =
  | { ok: true; inviteLink: string }
  | { ok: false; error: string };

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

export const sendPrincipalInviteServer = createServerFn({ method: "POST" })
  .validator((input: SendPrincipalInviteInput) => input)
  .handler(async ({ data }): Promise<SendPrincipalInviteResult> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    if (auth.user.schoolId !== data.schoolId || !["owner", "admin", "super_admin"].includes(auth.user.role)) {
      return { ok: false, error: "Only the school owner can invite a principal." };
    }
    const sb = svcClient();

    const { error } = await sb.auth.admin.inviteUserByEmail(
      data.principalEmail,
      {
        data: {
          full_name: data.principalName,
          role: "principal",
          school_id: data.schoolId,
          campus_id: data.campusId ?? null,
          invited_via: "principal_invite",
        },
        redirectTo: data.inviteLink,
      },
    );

    if (error) {
      if (
        error.message.includes("already been registered") ||
        error.message.includes("already exists") ||
        error.message.includes("User already registered")
      ) {
        return {
          ok: false,
          error:
            "An account with this email already exists. If they were previously invited, ask them to check their email (including spam) or use the invite link directly.",
        };
      }
      return { ok: false, error: error.message };
    }

    return { ok: true, inviteLink: data.inviteLink };
  });

/* ------------------------------------------------------------------ */
/* Accept invite (teachers, finance staff)                            */
/* ------------------------------------------------------------------ */

export type AcceptInviteInput = {
  name: string;
  email: string;
  password: string;
  role: string;
  schoolId: string;
};

export type AcceptInviteResult =
  | { ok: true; userId: string }
  | { ok: false; error: string };

/**
 * Creates an auth user auto-confirmed (no confirmation email sent) and
 * writes the user_roles + profiles rows using the service role key,
 * bypassing RLS. This replaces the client-side `signUp()` call that
 * triggered a redundant confirmation email and hit Supabase's rate limit.
 */
export const acceptInviteServer = createServerFn({ method: "POST" })
  .validator((input: AcceptInviteInput) => input)
  .handler(async ({ data }): Promise<AcceptInviteResult> => {
    const sb = svcClient();

    const { data: userData, error: createError } = await sb.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: {
        full_name: data.name,
        role: data.role,
        school_id: data.schoolId,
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
            error:
              "An account with this email already exists. Try signing in instead.",
          };
        }
        return { ok: false, error: createError.message };
      }
      return { ok: false, error: "Failed to create user account." };
    }

    const dbRole = data.role === "finance_staff" ? "finance" : data.role;

    // A database trigger auto-creates a user_roles row (with school_id=null)
    // when createUser fires. UPDATE it with the correct school_id; if no
    // row exists (no trigger), INSERT one.
    const { data: updated } = await sb
      .from("user_roles")
      .update({ school_id: data.schoolId })
      .eq("user_id", user.id)
      .eq("role", dbRole)
      .select();
    if (!updated || updated.length === 0) {
      await sb.from("user_roles").insert({
        user_id: user.id,
        role: dbRole,
        school_id: data.schoolId,
      });
    }

    // Upsert profile (service role bypasses RLS)
    const { error: profileError } = await sb
      .from("profiles")
      .upsert(
        { id: user.id, full_name: data.name, email: data.email, school_id: data.schoolId },
        { onConflict: "id" },
      );
    if (profileError) {
      // Profile may already exist via trigger — try update instead
      await sb
        .from("profiles")
        .update({ full_name: data.name, school_id: data.schoolId })
        .eq("id", user.id);
    }

    return { ok: true, userId: user.id };
  });

// NOTE: The legacy completePrincipalInviteServer flow (Supabase
// inviteUserByEmail → set-password) has been removed.  All staff
// invitations now use the staff_invitations table + completeStaffInviteServer
// flow, which validates identity from the Supabase Auth session and applies
// the role from the invitation record server-side.
