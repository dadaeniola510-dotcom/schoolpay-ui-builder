/**
 * Server functions for the per-school public homepage (/s/[school-slug]).
 *
 * - getSchoolHomepageServer: public (no auth) — resolves a school by slug and
 *   returns its row + homepage settings. The routing layer is thin: swapping
 *   to subdomain-based routing later only changes how the slug is obtained,
 *   not this resolver.
 * - saveSchoolHomepageSettingsServer: principal/owner only (requireSchoolAdmin).
 * - uploadSchoolHomepageImageServer: principal/owner only; uploads to the
 *   public `school-homepage-media` Supabase storage bucket.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireSchoolAdmin } from "./auth-guard.server";
import { extractSchoolSubdomain } from "./url";
import { MAX_CAMPUS_PHOTOS, IMAGE_TYPES, MAX_IMAGE_BYTES } from "./school-homepage";
import type { SchoolHomepageSettingsRow } from "./school-homepage";

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

/** Supabase storage bucket for school-uploaded homepage media (public reads). */
const MEDIA_BUCKET = "school-homepage-media";

/* ------------------------------------------------------------------ */
/* Public resolver                                                     */
/* ------------------------------------------------------------------ */

export type GetSchoolHomepageInput = { slug: string };

export type GetSchoolHomepageResult =
  | {
      ok: true;
      school: { id: string; name: string; slug: string; address: string | null; phone: string | null; plan: string | null };
      settings: SchoolHomepageSettingsRow | null;
    }
  | { ok: false; error: string };

export const getSchoolHomepageServer = createServerFn({ method: "GET" })
  .validator((input: GetSchoolHomepageInput) => input)
  .handler(async ({ data }): Promise<GetSchoolHomepageResult> => {
    const slug = (data.slug ?? "").trim().toLowerCase();
    if (!slug) return { ok: false, error: "School not found." };

    const sb = svcClient();
    const { data: school, error } = await sb
      .from("schools")
      .select("id, name, slug, address, phone, plan")
      .eq("slug", slug)
      .maybeSingle();

    if (error) return { ok: false, error: error.message };
    if (!school) return { ok: false, error: "School not found." };

    const { data: settings, error: settingsErr } = await sb
      .from("school_homepage_settings")
      .select("*")
      .eq("school_id", school.id)
      .maybeSingle();

    if (settingsErr) return { ok: false, error: settingsErr.message };

    return {
      ok: true,
      school: {
        id: school.id,
        name: school.name,
        slug: school.slug ?? slug ?? "",
        address: school.address,
        phone: school.phone,
        plan: school.plan ?? null,
      },
      settings: (settings as SchoolHomepageSettingsRow) ?? null,
    };
  });

/**
 * Subdomain resolver: detects a school slug from the request's Host header
 * (SERVER-SIDE ONLY) and loads the school's homepage data. Called by the
 * index route's loader so that {slug}.schoolpaylite.com.ng/ renders the
 * school homepage directly at "/" — no URL rewrite, no hydration mismatch.
 *
 * Returns { subdomain: false } when the host is the root domain, a reserved
 * subdomain, or APP_URL is unset (dev/preview). Returns { subdomain: true,
 * result } when a school slug is extracted; result.ok may be false if the
 * slug doesn't match a school (caller should 404).
 */
export type GetSubdomainSchoolResult =
  | { subdomain: false }
  | { subdomain: true; result: GetSchoolHomepageResult };

export const getSubdomainSchoolServer = createServerFn({ method: "GET" })
  .handler(async (): Promise<GetSubdomainSchoolResult> => {
    const { getRequest } = await import("@tanstack/react-start/server");
    const request = getRequest() as Request | null;
    const host = request?.headers.get("host") ?? "";
    const slug = extractSchoolSubdomain(host);
    const sb = svcClient();
    let schoolQuery = sb.from("schools").select("id, name, slug, address, phone, plan");
    if (slug) {
      schoolQuery = schoolQuery.eq("slug", slug);
    } else {
      // A school's own domain (e.g. kingdavidschools.com.ng): resolve the school
      // from the host name and show its homepage directly, no redirect.
      const h = (host.split(":")[0] ?? "").toLowerCase();
      const app = (process.env["APP_URL"] ?? "").replace(/^https?:\/\//, "").replace(/\/.*$/, "").toLowerCase().replace(/^www\./, "");
      const isOurs = !h || h === "localhost" || h.endsWith(".vercel.app") || (app && (h === app || h === `www.${app}` || h.endsWith(`.${app}`)));
      if (isOurs) return { subdomain: false };
      const bare = h.replace(/^www\./, "");
      schoolQuery = schoolQuery.in("custom_domain", [bare, `www.${bare}`]).limit(1);
    }
    const { data: school, error } = await schoolQuery.maybeSingle();
    if (!slug && !school) return { subdomain: false };

    if (error) return { subdomain: true, result: { ok: false, error: error.message } };
    if (!school) return { subdomain: true, result: { ok: false, error: "School not found." } };

    const { data: settings, error: settingsErr } = await sb
      .from("school_homepage_settings")
      .select("*")
      .eq("school_id", school.id)
      .maybeSingle();

    if (settingsErr) return { subdomain: true, result: { ok: false, error: settingsErr.message } };

    return {
      subdomain: true,
      result: {
        ok: true,
        school: {
          id: school.id,
          name: school.name,
          slug: school.slug ?? slug,
          address: school.address,
          phone: school.phone,
          plan: school.plan ?? null,
        },
        settings: (settings as SchoolHomepageSettingsRow) ?? null,
      },
    };
  });

/**
 * List every school slug that has a public homepage (used by the sitemap).
 * Returns slugs for all schools that have a non-empty slug — the public
 * resolver exposes the same set, so the sitemap matches what is reachable.
 */
export async function listPublicSchoolSlugs(): Promise<string[]> {
  const sb = svcClient();
  const { data } = await sb
    .from("schools")
    .select("slug")
    .not("slug", "is", null)
    .neq("slug", "");
  return (data ?? []).map((s: { slug: string | null }) => s.slug).filter((s): s is string => Boolean(s));
}

/* ------------------------------------------------------------------ */
/* Save settings (principal / owner)                                   */
/* ------------------------------------------------------------------ */

export type SaveHomepageSettingsInput = {
  schoolId: string;
  displayName: string;
  tagline: string;
  primaryColor: string;
  address: string;
  phone: string;
  logoUrl: string | null;
  heroImageUrl: string | null;
  campusPhotos: string[];
  statYears: string;
  statStudents: string;
  statRatio: string;
  email?: string;
  workingHours?: string;
  about?: string;
  vision?: string;
  mission?: string;
  coreValues?: string;
  curriculum?: string;
};

export type SaveHomepageSettingsResult =
  | { ok: true; settings: SchoolHomepageSettingsRow }
  | { ok: false; error: string };

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const SAFE_URL = /^https:\/\/\S+$/i;

export const saveSchoolHomepageSettingsServer = createServerFn({ method: "POST" })
  .validator((input: SaveHomepageSettingsInput) => input)
  .handler(async ({ data }): Promise<SaveHomepageSettingsResult> => {
    const auth = await requireSchoolAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };

    // --- validate -----------------------------------------------------
    const displayName = data.displayName.trim().slice(0, 80);
    const tagline = data.tagline.trim().slice(0, 120);
    const address = data.address.trim().slice(0, 200);
    const phone = data.phone.trim().slice(0, 40);
    const statYears = data.statYears.trim().slice(0, 12);
    const statStudents = data.statStudents.trim().slice(0, 12);
    const statRatio = data.statRatio.trim().slice(0, 12);
    const primaryColor = data.primaryColor.trim().toLowerCase();

    if (!displayName) return { ok: false, error: "Display name is required." };
    if (!HEX_COLOR.test(primaryColor))
      return { ok: false, error: "Primary colour must be a hex value like #6366f1." };

    const campusPhotos = (Array.isArray(data.campusPhotos) ? data.campusPhotos : [])
      .filter((u): u is string => typeof u === "string" && SAFE_URL.test(u))
      .slice(0, MAX_CAMPUS_PHOTOS);

    for (const [label, url] of [
      ["Logo", data.logoUrl],
      ["Hero image", data.heroImageUrl],
    ] as const) {
      if (url && !SAFE_URL.test(url)) return { ok: false, error: `${label} URL is invalid.` };
    }

    // --- upsert -------------------------------------------------------
    const sb = svcClient();
    const row = {
      school_id: data.schoolId,
      display_name: displayName,
      tagline,
      primary_color: primaryColor,
      address,
      phone,
      logo_url: data.logoUrl,
      hero_image_url: data.heroImageUrl,
      campus_photos: campusPhotos,
      stat_years: statYears,
      stat_students: statStudents,
      stat_ratio: statRatio,
      email: (data.email ?? "").trim().slice(0, 120),
      working_hours: (data.workingHours ?? "").trim().slice(0, 120),
      about: (data.about ?? "").trim().slice(0, 1200),
      vision: (data.vision ?? "").trim().slice(0, 500),
      mission: (data.mission ?? "").trim().slice(0, 500),
      core_values: (data.coreValues ?? "").trim().slice(0, 400),
      curriculum: (data.curriculum ?? "").trim().slice(0, 600),
      updated_at: new Date().toISOString(),
    };

    const { data: saved, error } = await sb
      .from("school_homepage_settings")
      .upsert(row, { onConflict: "school_id" })
      .select("*")
      .single();

    if (error) return { ok: false, error: error.message };
    return { ok: true, settings: saved as SchoolHomepageSettingsRow };
  });

/* ------------------------------------------------------------------ */
/* Image upload (principal / owner)                                    */
/* ------------------------------------------------------------------ */

export type UploadHomepageImageInput = {
  schoolId: string;
  fileBase64: string;
  filename: string;
  contentType: string;
};

export type UploadHomepageImageResult =
  | { ok: true; url: string }
  | { ok: false; error: string };

function safeFilename(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, "-")
      .replace(/-+/g, "-")
      .slice(-60) || "image"
  );
}

export const uploadSchoolHomepageImageServer = createServerFn({ method: "POST" })
  .validator((input: UploadHomepageImageInput) => input)
  .handler(async ({ data }): Promise<UploadHomepageImageResult> => {
    const auth = await requireSchoolAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };

    // --- validate type & size -----------------------------------------
    const contentType = (data.contentType ?? "").toLowerCase();
    if (!IMAGE_TYPES.includes(contentType))
      return { ok: false, error: "Only PNG, JPEG, WebP or GIF images are allowed." };

    const buffer = Buffer.from(data.fileBase64, "base64");
    if (buffer.length === 0) return { ok: false, error: "The image is empty." };
    if (buffer.length > MAX_IMAGE_BYTES)
      return { ok: false, error: "Image must be 5 MB or smaller." };

    // --- upload to storage ---------------------------------------------
    const sb = svcClient();
    const path = `${data.schoolId}/${Date.now()}_${safeFilename(data.filename ?? "image")}`;
    const { error } = await sb.storage
      .from(MEDIA_BUCKET)
      .upload(path, buffer, { contentType, upsert: false });

    if (error) return { ok: false, error: error.message };

    const url = sb.storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl;
    return { ok: true, url };
  });
