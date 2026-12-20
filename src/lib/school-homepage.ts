/**
 * Shared types, defaults and resolver for the per-school public homepage
 * (the Aurelia Academy template at /s/[school-slug]).
 *
 * Structure is fixed for every school — only the values in SchoolSiteData
 * vary. When a school hasn't customised something, the Aurelia defaults below
 * are used so a homepage never renders empty.
 */
import type { SchoolRow } from "./supabase-data";
import { planAllowsWhiteLabel } from "./branding";

/* ------------------------------------------------------------------ */
/* Types                                                              */
/* ------------------------------------------------------------------ */

export type SchoolHomepageSettingsRow = {
  school_id: string;
  display_name: string | null;
  tagline: string | null;
  primary_color: string | null;
  address: string | null;
  phone: string | null;
  logo_url: string | null;
  hero_image_url: string | null;
  campus_photos: string[] | null;
  stat_years: string | null;
  stat_students: string | null;
  stat_ratio: string | null;
  updated_at: string | null;
  // Branding columns added by migration 0024 (white-label)
  secondary_color: string | null;
  accent_color: string | null;
  background_color: string | null;
  text_color: string | null;
  school_motto: string | null;
  favicon_url: string | null;
  branding_enabled: boolean | null;
  show_powered_by: boolean | null;
  // Website content added by migration 0042
  email: string | null;
  working_hours: string | null;
  about: string | null;
  vision: string | null;
  mission: string | null;
  core_values: string | null;
  curriculum: string | null;
};

/** Fully-resolved homepage data — defaults already applied. */
export type SchoolSiteData = {
  schoolId: string;
  slug: string;
  schoolName: string;
  displayName: string;
  tagline: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  textColor: string;
  motto: string;
  faviconUrl: string | null;
  address: string;
  phone: string;
  logoUrl: string | null;
  heroImageUrl: string;
  campusPhotos: string[];
  statYears: string;
  statStudents: string;
  statRatio: string;
  /** True only when the school typed its own numbers (we never show made-up stats). */
  hasStats: boolean;
  email: string;
  workingHours: string;
  about: string;
  vision: string;
  mission: string;
  /** One value per line. */
  coreValues: string[];
  /** One item per line. */
  curriculum: string[];
  /** Resolved "Powered by" visibility — plan-gated (free/small always show). */
  showPoweredBy: boolean;
};

/* ------------------------------------------------------------------ */
/* Aurelia defaults                                                    */
/* ------------------------------------------------------------------ */

export const DEFAULT_PRIMARY_COLOR = "#6366f1";
export const DEFAULT_TAGLINE = "Learn Beyond Limits";
export const DEFAULT_STAT_YEARS = "25";
export const DEFAULT_STAT_STUDENTS = "1,200+";
export const DEFAULT_STAT_RATIO = "15:1";

export const DEFAULT_HERO_IMAGE =
  "https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=1600&q=80";
export const DEFAULT_CAMPUS_PHOTOS = [
  "https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1580582932707-520aed937b7b?auto=format&fit=crop&w=1200&q=80",
];

/** Cap for school-uploaded campus photos (settings UI + server validation). */
export const MAX_CAMPUS_PHOTOS = 6;

export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

function lines(v: string | null | undefined, fallback: string[]): string[] {
  const out = (v ?? "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean).slice(0, 12);
  return out.length ? out : fallback;
}

/** Validates a hex colour; returns null if invalid or empty. */
function validHex(h: string | null | undefined): string | null {
  if (!h) return null;
  const c = h.trim();
  const v = c.startsWith("#") ? c : `#${c}`;
  return /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : null;
}

/* ------------------------------------------------------------------ */
/* Resolver                                                           */
/* ------------------------------------------------------------------ */

/**
 * Applies per-school settings over the Aurelia defaults. Schools table
 * values (name/slug) are the base; homepage settings override where set.
 */
export function buildSchoolSiteData(
  school: Pick<SchoolRow, "id" | "name" | "slug" | "address" | "phone" | "plan">,
  settings: SchoolHomepageSettingsRow | null,
): SchoolSiteData {
  const campusPhotos =
    Array.isArray(settings?.campus_photos) && settings.campus_photos.length > 0
      ? settings.campus_photos.slice(0, MAX_CAMPUS_PHOTOS)
      : DEFAULT_CAMPUS_PHOTOS;

  // Resolve "Powered by" attribution: lower tiers (free/small) always show it;
  // Medium/Large/Custom may hide it if show_powered_by=false in settings.
  // Uses the same planAllowsWhiteLabel() helper as the dashboard PoweredByFooter
  // so the logic is never duplicated.
  const showPoweredBy = planAllowsWhiteLabel(school.plan)
    ? (settings?.show_powered_by ?? true)
    : true;

  return {
    schoolId: school.id,
    slug: school.slug ?? "",
    schoolName: school.name,
    displayName: settings?.display_name?.trim() || school.name,
    tagline: settings?.tagline?.trim() || DEFAULT_TAGLINE,
    primaryColor: validHex(settings?.primary_color) ?? DEFAULT_PRIMARY_COLOR,
    secondaryColor: validHex(settings?.secondary_color) ?? DEFAULT_PRIMARY_COLOR,
    accentColor: validHex(settings?.accent_color) ?? DEFAULT_PRIMARY_COLOR,
    backgroundColor: validHex(settings?.background_color) ?? "#ffffff",
    textColor: validHex(settings?.text_color) ?? "#1a1a1a",
    motto: settings?.school_motto?.trim() || "",
    faviconUrl: settings?.favicon_url || null,
    address:
      settings?.address?.trim() ||
      school.address ||
      "Visit our campus — address available on request.",
    phone: settings?.phone?.trim() || school.phone || "",
    logoUrl: settings?.logo_url || null,
    heroImageUrl: settings?.hero_image_url || DEFAULT_HERO_IMAGE,
    campusPhotos,
    statYears: settings?.stat_years?.trim() || DEFAULT_STAT_YEARS,
    statStudents: settings?.stat_students?.trim() || DEFAULT_STAT_STUDENTS,
    statRatio: settings?.stat_ratio?.trim() || DEFAULT_STAT_RATIO,
    hasStats: !!(settings?.stat_years?.trim() || settings?.stat_students?.trim() || settings?.stat_ratio?.trim()),
    email: settings?.email?.trim() || "",
    workingHours: settings?.working_hours?.trim() || "Mon – Fri: 8:00 AM to 4:00 PM",
    about:
      settings?.about?.trim() ||
      `${settings?.display_name?.trim() || school.name} is a school where every child is known by name, challenged to do their best and supported to grow in character as well as in learning.`,
    vision:
      settings?.vision?.trim() ||
      "To develop confident, capable pupils who grow into responsible leaders in their community and beyond.",
    mission:
      settings?.mission?.trim() ||
      "To give every child a safe, caring and well-organised place to learn, discover their gifts and be the best they can be.",
    coreValues: lines(settings?.core_values, ["Integrity", "Excellence", "Discipline", "Respect", "Teamwork"]),
    curriculum: lines(settings?.curriculum, []),
    showPoweredBy,
  };
}
