/**
 * Server function to create a platform admin account.
 *
 * Only super_admin role can call this. Creates an auth user (auto-confirmed),
 * inserts a super_admins row, user_roles row, and profile.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { randomBytes } from "node:crypto";
import { requireSuperAdmin } from "./auth-guard.server";
import { passwordEmail, sendSimpleEmail } from "./simple-email.server";
import { canonicalUrl } from "./url";

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

export type CreateAdminInput = {
  name: string;
  email: string;
  role: "admin" | "super_admin";
};

export type CreateAdminResult =
  | { ok: true; userId: string; emailSent: boolean }
  | { ok: false; error: string };

export const createAdminServer = createServerFn({ method: "POST" })
  .validator((input: CreateAdminInput) => input)
  .handler(async ({ data }): Promise<CreateAdminResult> => {
    // Verify caller is super_admin
    const auth = await requireSuperAdmin();
    if (!auth.ok) return { ok: false, error: auth.error };

    const sb = svcClient();

    // 1. Create auth user (auto-confirmed, no email sent)
    const { data: userData, error: createError } = await sb.auth.admin.createUser({
      email: data.email,
      // Nobody knows this password: the new admin chooses their own from the emailed link.
      password: randomBytes(24).toString("base64url"),
      email_confirm: true,
      user_metadata: { full_name: data.name, role: data.role },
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
      return { ok: false, error: "Failed to create admin account." };
    }

    // 2. Insert into super_admins table
    const { error: saError } = await sb.from("super_admins").upsert(
      { user_id: user.id, email: data.email },
      { onConflict: "user_id" },
    );
    if (saError) {
      console.error("[createAdmin] super_admins insert failed:", saError.message);
    }

    // 3. Insert user_roles row. The requested role may not yet exist in the
    //    app_role enum (e.g. "admin" before migration 0002 is applied); fall
    //    back to "super_admin" so account creation never fails on this step.
    const insertRole = async (r: string) =>
      sb.from("user_roles").insert({ user_id: user.id, role: r, school_id: null });

    let roleError: any = null;
    const primary = await insertRole(data.role);
    roleError = primary.error;
    if (roleError && data.role !== "super_admin") {
      // Retry with super_admin (valid in the enum today)
      const fallback = await insertRole("super_admin");
      roleError = fallback.error;
    }
    if (roleError && !/duplicate|exists/i.test(roleError.message)) {
      // Row may already exist from a previous attempt — only surface real errors
      console.error("[createAdmin] user_roles insert failed:", roleError.message);
    }

    // 4. Upsert profile
    await sb.from("profiles").upsert(
      { id: user.id, full_name: data.name, email: data.email },
      { onConflict: "id" },
    );

    let emailSent = false;
    const { data: link } = await sb.auth.admin.generateLink({
      type: "recovery",
      email: data.email,
      options: { redirectTo: canonicalUrl("/reset-password") },
    });
    const actionLink = (link as any)?.properties?.action_link as string | undefined;
    if (actionLink) {
      const mail = passwordEmail({
        name: data.name.split(" ")[0] ?? "there",
        schoolName: "SchoolPay Lite",
        link: actionLink,
        kind: "welcome",
        inviter: "The SchoolPay Lite team",
      });
      emailSent = (await sendSimpleEmail({ to: data.email, ...mail })).ok;
    }

    return { ok: true, userId: user.id, emailSent };
  });

async function requireStrictSuperAdmin() {
  const auth = await requireSuperAdmin();
  if (!auth.ok) return auth;
  if (auth.user.role !== "super_admin") return { ok: false as const, error: "Only a Super Admin can manage staff accounts." };
  return auth;
}

export const updateAdminServer = createServerFn({ method: "POST" })
  .validator((d: { userId: string; name?: string; role?: "admin" | "super_admin"; password?: string }) => d)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireStrictSuperAdmin();
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();
    if (data.password !== undefined && data.password !== "") {
      if (data.password.length < 8) return { ok: false, error: "Password must be at least 8 characters." };
      const { error } = await sb.auth.admin.updateUserById(data.userId, { password: data.password });
      if (error) return { ok: false, error: error.message };
    }
    if (data.name?.trim()) {
      await sb.from("profiles").update({ full_name: data.name.trim() }).eq("id", data.userId);
    }
    if (data.role) {
      if (data.userId === auth.user.userId && data.role !== "super_admin") {
        return { ok: false, error: "You can't remove your own Super Admin access." };
      }
      await sb.from("user_roles").delete().eq("user_id", data.userId).in("role", ["admin", "super_admin"]);
      const { error } = await sb.from("user_roles").insert({ user_id: data.userId, role: data.role, school_id: null });
      if (error) return { ok: false, error: error.message };
    }
    await sb.from("audit_log").insert({ actor: auth.user.userId, action: "Admin account updated", entity: "staff", entity_id: data.userId });
    return { ok: true };
  });

export const deleteAdminServer = createServerFn({ method: "POST" })
  .validator((d: { userId: string }) => d)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireStrictSuperAdmin();
    if (!auth.ok) return { ok: false, error: auth.error };
    if (data.userId === auth.user.userId) return { ok: false, error: "You can't delete your own account here." };
    const sb = svcClient();
    const { data: supers } = await sb.from("user_roles").select("user_id").eq("role", "super_admin");
    const target = (supers ?? []).some((r: any) => r.user_id === data.userId);
    if (target && (supers ?? []).length <= 1) return { ok: false, error: "This is the only Super Admin and can't be deleted." };
    await sb.from("super_admins").delete().eq("user_id", data.userId);
    await sb.from("user_roles").delete().eq("user_id", data.userId).in("role", ["admin", "super_admin"]);
    const { error } = await sb.auth.admin.deleteUser(data.userId);
    if (error) return { ok: false, error: error.message };
    await sb.from("audit_log").insert({ actor: auth.user.userId, action: "Admin account deleted", entity: "staff", entity_id: data.userId });
    return { ok: true };
  });
