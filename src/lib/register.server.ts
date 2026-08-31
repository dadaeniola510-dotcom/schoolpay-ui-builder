/**
 * Server function for school registration.
 *
 * Creates a real Supabase auth user for the owner, inserts the school record
 * (status=pending), links the owner's profile to the school, and assigns the
 * owner role via user_roles — all using the service-role key so RLS is bypassed.
 *
 * The browser calls this function; it never sees the service-role key.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import type { PricingTier } from "./pricing";

export type RegisterSchoolInput = {
  name: string;
  address: string;
  state: string;
  phone: string;
  email: string;
  proprietor: string;
  principalName: string;
  principalEmail: string;
  principalPhone: string;
  cacNumber: string;
  moeNumber: string;
  selectedTier: PricingTier;
  pupilEstimate: number;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  ownerPassword: string;
};

export type RegisterSchoolResult =
  | { ok: true; schoolId: string; email: string }
  | { ok: false; error: string };

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export const registerSchoolServer = createServerFn({ method: "POST" })
  .validator((input: RegisterSchoolInput) => input)
  .handler(async ({ data }): Promise<RegisterSchoolResult> => {
    const sb = svcClient();

    // 1. Create the auth user (email_confirm=true so they can sign in immediately)
    const { data: authData, error: authError } = await sb.auth.admin.createUser({
      email: data.ownerEmail,
      password: data.ownerPassword,
      email_confirm: true,
      user_metadata: { full_name: data.ownerName },
    });

    if (authError) {
      return { ok: false, error: authError.message };
    }

    const userId = authData.user.id;

    // 2. Insert the school record
    const { data: school, error: schoolError } = await sb
      .from("schools")
      .insert({
        name: data.name,
        slug: slugify(data.name) || `school-${Date.now()}`,
        email: data.email,
        phone: data.phone,
        address: `${data.address}, ${data.state}`,
        status: "pending",
        plan: data.selectedTier.toLowerCase(),
        pupil_cap: data.pupilEstimate || 0,
        created_by: userId,
      })
      .select()
      .single();

    if (schoolError || !school) {
      // Roll back the auth user
      await sb.auth.admin.deleteUser(userId);
      return { ok: false, error: schoolError?.message ?? "Failed to create school record." };
    }

    // 3. Update the profile (auto-created by trigger) with school_id + phone
    await sb
      .from("profiles")
      .update({ school_id: school.id, phone: data.ownerPhone })
      .eq("id", userId);

    // 4. Insert user_roles row
    const { error: roleError } = await sb
      .from("user_roles")
      .insert({ user_id: userId, role: "owner", school_id: school.id });

    if (roleError) {
      // Non-fatal — the user can still sign in. Log for investigation.
      console.error("[register] Failed to insert user_roles:", roleError.message);
    }

    return { ok: true, schoolId: school.id, email: data.ownerEmail };
  });
