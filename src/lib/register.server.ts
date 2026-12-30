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

import { tierForPupilCount } from "./pricing";
import { isReservedSubdomain } from "./url";

export type RegisterSchoolInput = {
  // School
  name: string;
  schoolType: "primary" | "secondary" | "combined";
  address: string;
  state: string;
  phone: string;
  email: string;
  existingWebsiteUrl?: string;
  pupilEstimate: number;
  // Structure
  structure: "single" | "multi";
  /** Multi-campus only: campus names, first one is the main campus. */
  campusNames?: string[];
  // Verification (CAC or State MOE)
  cacNumber: string;
  moeNumber: string;
  /** Base64-encoded file contents (without the data: prefix). */
  cacDocBase64?: string;
  cacDocName?: string;
  cacDocContentType?: string;
  moeDocBase64?: string;
  moeDocName?: string;
  moeDocContentType?: string;
  // Owner account
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  ownerPassword: string;
  termsAccepted: boolean;
  /** Single-school owners who will also act as the principal. */
  ownerIsPrincipal?: boolean;
  // Branding
  brandingPrimaryColor?: string;
  brandingSecondaryColor?: string;
  brandingAccentColor?: string;
  brandingMotto?: string;
  brandingLogoBase64?: string;
  brandingLogoName?: string;
  brandingLogoContentType?: string;
};

export type RegisterSchoolResult =
  | { ok: true; schoolId: string; email: string }
  | { ok: false; error: string };

const MAX_DOC_BYTES = 5 * 1024 * 1024;
const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];
const DOC_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

type Sb = ReturnType<typeof svcClient>;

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
 * Collisions get a deterministic `-2`, `-3`, … suffix.
 */
async function uniqueSlug(sb: Sb, name: string): Promise<string> {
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

const safeName = (n: string) => n.replace(/[^a-z0-9._-]/gi, "-").slice(-80);

/**
 * Upload a base64 file to a bucket. Returns the storage PATH (not a URL) so
 * private documents are only ever exposed through short-lived signed URLs.
 */
async function uploadFile(
  sb: Sb,
  bucket: string,
  base64: string,
  filename: string,
  prefix: string,
  contentType: string,
): Promise<string | null> {
  try {
    const buffer = Buffer.from(base64, "base64");
    if (buffer.length === 0 || buffer.length > MAX_DOC_BYTES) return null;
    const path = `${prefix}/${Date.now()}_${safeName(filename)}`;
    const { error } = await sb.storage.from(bucket).upload(path, buffer, { contentType, upsert: false });
    if (error) {
      console.error(`[register] ${bucket} upload failed:`, error.message);
      return null;
    }
    return path;
  } catch (err) {
    console.error(`[register] ${bucket} upload error:`, err);
    return null;
  }
}

function campusCode(name: string, taken: Set<string>): string {
  const base = name.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8) || "CAMPUS";
  let code = base;
  let n = 1;
  while (taken.has(code)) code = base + n++;
  taken.add(code);
  return code;
}

const HEX = /^#[0-9a-fA-F]{6}$/;
const hexOrNull = (v?: string) => (v && HEX.test(v) ? v.toLowerCase() : null);

function validate(d: RegisterSchoolInput): string | null {
  if (!d.name?.trim()) return "Enter your school name.";
  if (!["primary", "secondary", "combined"].includes(d.schoolType)) return "Choose your school type.";
  if (!d.address?.trim() || !d.state?.trim()) return "Enter the school address and state.";
  if (!EMAIL_RE.test(d.email ?? "")) return "Enter a valid school email address.";
  if (!d.phone?.trim()) return "Enter the school phone number.";
  if (!d.ownerName?.trim()) return "Enter the owner's full name.";
  if (!EMAIL_RE.test(d.ownerEmail ?? "")) return "Enter a valid owner email address.";
  if (!d.ownerPhone?.trim()) return "Enter the owner's phone number.";
  if ((d.ownerPassword ?? "").length < 8) return "Password must be at least 8 characters.";
  if (d.termsAccepted !== true) return "Please accept the Terms and Privacy Policy.";
  if (!(Number(d.pupilEstimate) >= 1)) return "Enter your estimated number of pupils.";
  const hasCac = !!d.cacNumber?.trim() && !!d.cacDocBase64;
  const hasMoe = !!d.moeNumber?.trim() && !!d.moeDocBase64;
  if (!hasCac && !hasMoe)
    return "Provide a CAC number with its certificate, or a State Ministry of Education number with its approval document.";
  if ((d.cacDocBase64?.length ?? 0) > 9_000_000 || (d.moeDocBase64?.length ?? 0) > 9_000_000)
    return "Each document must be smaller than 6 MB.";
  if ((d.name?.length ?? 0) > 150 || (d.ownerName?.length ?? 0) > 120 || (d.address?.length ?? 0) > 300)
    return "One of the fields is too long.";
  if (d.structure !== "single" && d.structure !== "multi") return "Choose single school or multi-campus.";
  if (d.structure === "multi") {
    const names = (d.campusNames ?? []).map((n) => n.trim()).filter(Boolean);
    if (names.length < 2 || names.length > 15) return "Add between 2 and 15 campuses.";
    if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) return "Campus names must be different.";
  }
  if (d.existingWebsiteUrl && !/^https?:\/\/\S+\.\S+/i.test(d.existingWebsiteUrl.trim()))
    return "The website address should start with http:// or https://";
  return null;
}

export const registerSchoolServer = createServerFn({ method: "POST" })
  .validator((input: RegisterSchoolInput) => input)
  .handler(async ({ data }): Promise<RegisterSchoolResult> => {
    const invalid = validate(data);
    if (invalid) return { ok: false, error: invalid };

    const sb = svcClient();
    // Flood guard: cap sign-ups platform-wide per hour so bots can't mass-create schools.
    const { count: recent } = await sb
      .from("schools")
      .select("id", { count: "exact", head: true })
      .gte("created_at", new Date(Date.now() - 3600_000).toISOString());
    if ((recent ?? 0) >= 40) return { ok: false, error: "We're getting a lot of sign-ups right now. Please try again in a few minutes." };
    const ownerEmail = data.ownerEmail.trim().toLowerCase();
    const tier = tierForPupilCount(Number(data.pupilEstimate)).name;

    // 1. Create the auth user first so a duplicate email fails before any upload.
    const { data: authData, error: authError } = await sb.auth.admin.createUser({
      email: ownerEmail,
      password: data.ownerPassword,
      email_confirm: true,
      user_metadata: { full_name: data.ownerName.trim() },
    });
    if (authError || !authData?.user) {
      const msg = authError?.message ?? "Could not create the account.";
      return { ok: false, error: /already|registered/i.test(msg) ? "An account with this email already exists. Sign in instead." : msg };
    }
    const userId = authData.user.id;
    const rollback = async () => {
      await sb.auth.admin.deleteUser(userId);
    };

    // 2. School record
    const slug = await uniqueSlug(sb, data.name);
    const { data: school, error: schoolError } = await sb
      .from("schools")
      .insert({
        name: data.name.trim(),
        slug,
        email: data.email.trim(),
        phone: data.phone.trim(),
        address: `${data.address.trim()}, ${data.state.trim()}`,
        status: "pending",
        plan: tier.toLowerCase(),
        pupil_cap: Number(data.pupilEstimate),
        school_type: data.schoolType,
        multi_campus_enabled: data.structure === "multi",
        created_by: userId,
      })
      .select()
      .single();
    if (schoolError || !school) {
      await rollback();
      return { ok: false, error: schoolError?.message ?? "Failed to create school record." };
    }

    // 3. Profile + owner role (these are essential: roll everything back if the role fails)
    await sb.from("profiles").update({ school_id: school.id, phone: data.ownerPhone.trim() }).eq("id", userId);
    const { error: roleError } = await sb
      .from("user_roles")
      .insert({ user_id: userId, role: "owner", school_id: school.id });
    if (roleError) {
      console.error("[register] user_roles insert failed:", roleError.message);
      await sb.from("schools").delete().eq("id", school.id);
      await rollback();
      return { ok: false, error: "Could not finish creating your account. Please try again." };
    }

    // Owner also acts as principal (single school): a second, school-wide role row.
    if (data.ownerIsPrincipal === true) {
      const { error: prErr } = await sb
        .from("user_roles")
        .insert({ user_id: userId, role: "principal", school_id: school.id, campus_id: null });
      if (prErr) console.error("[register] owner-as-principal insert failed:", prErr.message);
    }

    // 4. Verification documents (private bucket; we keep paths only)
    const docPrefix = school.id;
    const docType = (t?: string) => (t && DOC_TYPES.includes(t) ? t : "application/octet-stream");
    const cacPath =
      data.cacDocBase64 && data.cacDocName
        ? await uploadFile(sb, "school-documents", data.cacDocBase64, data.cacDocName, docPrefix, docType(data.cacDocContentType))
        : null;
    const moePath =
      data.moeDocBase64 && data.moeDocName
        ? await uploadFile(sb, "school-documents", data.moeDocBase64, data.moeDocName, docPrefix, docType(data.moeDocContentType))
        : null;
    if (data.cacDocBase64 && !cacPath && !(data.moeDocBase64 && moePath)) {
      await sb.from("schools").delete().eq("id", school.id);
      await rollback();
      return { ok: false, error: "Your CAC document could not be uploaded (max 5 MB, PDF or image). Please try again." };
    }
    if (!cacPath && !moePath) {
      await sb.from("schools").delete().eq("id", school.id);
      await rollback();
      return { ok: false, error: "Your verification document could not be uploaded (max 5 MB, PDF or image). Please try again." };
    }

    // 5. Application record (everything submitted + review status)
    const { error: appError } = await sb.from("school_applications").insert({
      school_id: school.id,
      owner_user_id: userId,
      owner_name: data.ownerName.trim(),
      owner_phone: data.ownerPhone.trim(),
      state: data.state.trim(),
      school_type: data.schoolType,
      structure: data.structure,
      existing_website_url: data.existingWebsiteUrl?.trim() || null,
      estimated_pupils: Number(data.pupilEstimate),
      cac_number: data.cacNumber?.trim() || null,
      cac_document_path: cacPath,
      moe_number: data.moeNumber?.trim() || null,
      moe_document_path: moePath,
      owner_is_principal: data.ownerIsPrincipal === true,
      terms_accepted_at: new Date().toISOString(),
      review_status: "submitted",
    });
    if (appError) {
      console.error("[register] school_applications insert failed:", appError.message);
      await sb.from("schools").delete().eq("id", school.id);
      await rollback();
      return { ok: false, error: "Could not save your application. Please try again." };
    }

    // 6. Campuses (multi-campus schools define them now; first one is the main campus)
    if (data.structure === "multi") {
      const names = (data.campusNames ?? []).map((n) => n.trim()).filter(Boolean);
      const taken = new Set<string>();
      const rows = names.map((name, i) => ({
        school_id: school.id,
        name,
        campus_code: campusCode(name, taken),
        is_main_campus: i === 0,
      }));
      const { error: campErr } = await sb.from("campuses").insert(rows);
      if (campErr) console.error("[register] campuses insert failed:", campErr.message);
    }

    // 7. Branding (always create the settings row)
    let logoUrl: string | null = null;
    if (data.brandingLogoBase64 && data.brandingLogoName && LOGO_TYPES.includes(data.brandingLogoContentType ?? "")) {
      const path = await uploadFile(
        sb,
        "school-homepage-media",
        data.brandingLogoBase64,
        data.brandingLogoName,
        school.id,
        data.brandingLogoContentType!,
      );
      if (path) logoUrl = sb.storage.from("school-homepage-media").getPublicUrl(path).data.publicUrl;
    }
    if (logoUrl) await sb.from("schools").update({ logo_url: logoUrl }).eq("id", school.id);

    await sb.from("school_homepage_settings").upsert(
      {
        school_id: school.id,
        display_name: data.name.trim(),
        address: data.address.trim(),
        phone: data.phone.trim(),
        primary_color: hexOrNull(data.brandingPrimaryColor),
        secondary_color: hexOrNull(data.brandingSecondaryColor),
        accent_color: hexOrNull(data.brandingAccentColor),
        school_motto: data.brandingMotto?.trim() || null,
        logo_url: logoUrl,
        branding_enabled: true,
        show_powered_by: true,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "school_id" },
    );

    return { ok: true, schoolId: school.id, email: ownerEmail };
  });
