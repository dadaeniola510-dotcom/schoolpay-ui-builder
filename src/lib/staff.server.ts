/**
 * Server functions for direct staff account creation by owners.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { requireAuth } from "./auth-guard.server";
import { passwordEmail, sendSimpleEmail } from "./simple-email.server";
import { canonicalUrl } from "./url";

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

export type CreateFinanceStaffInput = {
  fullName: string;
  email: string;
  schoolId: string;
};

export type CreateFinanceStaffResult =
  | { ok: true; userId: string; emailSent: boolean }
  | { ok: false; error: string };

/**
 * Creates a finance staff auth account directly (no invite link needed).
 * Used by the owner dashboard for direct staff creation.
 */
export const createFinanceStaffServer = createServerFn({ method: "POST" })
  .validator((input: CreateFinanceStaffInput) => input)
  .handler(async ({ data }): Promise<CreateFinanceStaffResult> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    if (
      !auth.user.schoolId ||
      auth.user.schoolId !== data.schoolId ||
      !["owner", "admin", "super_admin"].includes(auth.user.role)
    ) {
      return { ok: false, error: "Only the school owner can add staff." };
    }
    if (!data.fullName?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((data.email ?? "").trim())) {
      return { ok: false, error: "Enter the staff member's name and a valid email address." };
    }
    const sb = svcClient();

    // 1. Create auth user (auto-confirmed, no email sent)
    const { data: userData, error: createError } = await sb.auth.admin.createUser({
      email: data.email.trim(),
      // Nobody knows this password: the staff member chooses their own from the emailed link.
      password: randomBytes(24).toString("base64url"),
      email_confirm: true,
      user_metadata: {
        full_name: data.fullName.trim(),
        role: "finance",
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
          return { ok: false, error: "An account with this email already exists." };
        }
        return { ok: false, error: createError.message };
      }
      return { ok: false, error: "Failed to create staff account." };
    }

    // 2. Assign finance role
    const { data: updated } = await sb
      .from("user_roles")
      .update({ school_id: data.schoolId })
      .eq("user_id", user.id)
      .eq("role", "finance")
      .select();
    if (!updated || updated.length === 0) {
      await sb.from("user_roles").insert({
        user_id: user.id,
        role: "finance",
        school_id: data.schoolId,
      });
    }

    // 3. Upsert profile
    const { error: profileError } = await sb
      .from("profiles")
      .upsert(
        { id: user.id, full_name: data.fullName.trim(), email: data.email.trim(), school_id: data.schoolId },
        { onConflict: "id" },
      );
    if (profileError) {
      await sb
        .from("profiles")
        .update({ full_name: data.fullName.trim(), school_id: data.schoolId })
        .eq("id", user.id);
    }

    // 4. Email a one-time link so the staff member chooses their own password.
    let emailSent = false;
    const { data: link } = await sb.auth.admin.generateLink({
      type: "recovery",
      email: data.email.trim(),
      options: { redirectTo: canonicalUrl("/reset-password") },
    });
    const actionLink = (link as any)?.properties?.action_link as string | undefined;
    if (actionLink) {
      const { data: school } = await sb.from("schools").select("name").eq("id", data.schoolId).maybeSingle();
      const mail = passwordEmail({
        name: data.fullName.trim().split(" ")[0] ?? "there",
        schoolName: school?.name ?? "your school",
        link: actionLink,
        kind: "welcome",
        inviter: "The school owner",
      });
      emailSent = (await sendSimpleEmail({ to: data.email.trim(), ...mail })).ok;
    }

    return { ok: true, userId: user.id, emailSent };
  });
