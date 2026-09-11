/**
 * Server function for school registration.
 *
 * Creates a real Supabase auth user for the owner, inserts the school record
 * (status=pending), links the owner's profile to the school, and assigns the
 * owner role via user_roles — all using the service-role key so RLS is bypassed.
 *
 * CAC/MOE documents are uploaded to the `school-documents` storage bucket and
 * their public URLs + numbers are stored in the auth user's `user_metadata` so
 * the Super Admin approvals screen can surface them without extra DB columns.
 *
 * The browser calls this function; it never sees the service-role key.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import type { PricingTier } from "./pricing";
import { isReservedSubdomain } from "./url";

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
  /** Base64-encoded file contents (without the data: prefix). */
  cacDocBase64?: string;
  cacDocName?: string;
  moeDocBase64?: string;
  moeDocName?: string;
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

/**
 * Build a unique, URL-safe, reserved-subdomain-safe slug for a new school.
 * Collisions (an existing school with the same slug) get a deterministic
 * `-2`, `-3`, … suffix so two schools never share a public subdomain.
 */
async function uniqueSlug(sb: ReturnType<typeof svcClient>, name: string): Promise<string> {
  let base = slugify(name) || `school-${Date.now()}`;
  if (isReservedSubdomain(base)) base = `${base}-school`;
  let slug = base;
  let n = 2;
  for (;;) {
    const { data } = await sb.from("schools").select("id").eq("slug", slug).maybeSingle();
    if (!data) return slug;
    slug = `${base}-${n++}`;
  }
}

/** Upload a base64-encoded file to the school-documents bucket. Returns the public URL. */
async function uploadDocument(
  sb: ReturnType<typeof svcClient>,
  base64: string,
  filename: string,
  prefix: string,
): Promise<string | null> {
  try {
    const buffer = Buffer.from(base64, "base64");
    const path = `${prefix}/${Date.now()}_${filename}`;
    const { error } = await sb.storage
      .from("school-documents")
      .upload(path, buffer, { contentType: "application/octet-stream", upsert: false });
    if (error) {
      console.error("[register] Storage upload failed:", error.message);
      return null;
    }
    return sb.storage.from("school-documents").getPublicUrl(path).data.publicUrl;
  } catch (err) {
    console.error("[register] Storage upload error:", err);
    return null;
  }
}

export const registerSchoolServer = createServerFn({ method: "POST" })
  .validator((input: RegisterSchoolInput) => input)
  .handler(async ({ data }): Promise<RegisterSchoolResult> => {
    const sb = svcClient();

    // 1. Upload documents to storage (before creating the user so URLs are ready)
    let cacDocUrl: string | null = null;
    let moeDocUrl: string | null = null;
    const uploadPrefix = slugify(data.ownerEmail) || `reg-${Date.now()}`;

    if (data.cacDocBase64 && data.cacDocName) {
      cacDocUrl = await uploadDocument(sb, data.cacDocBase64, data.cacDocName, uploadPrefix);
    }
    if (data.moeDocBase64 && data.moeDocName) {
      moeDocUrl = await uploadDocument(sb, data.moeDocBase64, data.moeDocName, uploadPrefix);
    }

    // 2. Create the auth user (email_confirm=true so they can sign in immediately)
    //    CAC/MOE data is stored in user_metadata for the approvals screen to read.
    const { data: authData, error: authError } = await sb.auth.admin.createUser({
      email: data.ownerEmail,
      password: data.ownerPassword,
      email_confirm: true,
      user_metadata: {
        full_name: data.ownerName,
        cac_number: data.cacNumber || null,
        cac_document_url: cacDocUrl,
        moe_number: data.moeNumber || null,
        moe_document_url: moeDocUrl,
      },
    });

    if (authError) {
      return { ok: false, error: authError.message };
    }

    const userId = authData.user.id;

    // 3. Insert the school record
    const { data: school, error: schoolError } = await sb
      .from("schools")
      .insert({
        name: data.name,
        slug: await uniqueSlug(sb, data.name),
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

    // 4. Update the profile (auto-created by trigger) with school_id + phone
    await sb
      .from("profiles")
      .update({ school_id: school.id, phone: data.ownerPhone })
      .eq("id", userId);

    // 5. Insert user_roles row
    const { error: roleError } = await sb
      .from("user_roles")
      .insert({ user_id: userId, role: "owner", school_id: school.id });

    if (roleError) {
      // Non-fatal — the user can still sign in. Log for investigation.
      console.error("[register] Failed to insert user_roles:", roleError.message);
    }

    return { ok: true, schoolId: school.id, email: data.ownerEmail };
  });
