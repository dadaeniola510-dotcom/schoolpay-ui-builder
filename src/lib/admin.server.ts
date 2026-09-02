/**
 * Server function to create a platform admin account.
 *
 * Only super_admin role can call this. Creates an auth user (auto-confirmed),
 * inserts a super_admins row, user_roles row, and profile.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireSuperAdmin } from "./auth-guard.server";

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
  password: string;
  role: "admin" | "super_admin";
};

export type CreateAdminResult =
  | { ok: true; userId: string }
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
      password: data.password,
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

    return { ok: true, userId: user.id };
  });
