/**
 * Shared types, defaults and resolver for the per-school public homepage
 * (the Aurelia Academy template at /s/[school-slug]).
 *
 * Structure is fixed for every school — only the values in SchoolSiteData
 * vary. When a school hasn't customised something, the Aurelia defaults below
 * are used so a homepage never renders empty.
 */
import type { SchoolRow } from "./supabase-data";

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
};

/** Fully-resolved homepage data — defaults already applied. */
export type SchoolSiteData = {
  schoolId: string;
  slug: string;
  schoolName: string;
  displayName: string;
  tagline: string;
  primaryColor: string;
  address: string;
  phone: string;
  logoUrl: string | null;
  heroImageUrl: string;
  campusPhotos: string[];
  statYears: string;
  statStudents: string;
  statRatio: string;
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

/* ------------------------------------------------------------------ */
/* Resolver                                                           */
/* ------------------------------------------------------------------ */

/**
 * Applies per-school settings over the Aurelia defaults. Schools table
 * values (name/slug) are the base; homepage settings override where set.
 */
export function buildSchoolSiteData(
  school: Pick<SchoolRow, "id" | "name" | "slug" | "address" | "phone">,
  settings: SchoolHomepageSettingsRow | null,
): SchoolSiteData {
  const campusPhotos =
    Array.isArray(settings?.campus_photos) && settings.campus_photos.length > 0
      ? settings.campus_photos.slice(0, MAX_CAMPUS_PHOTOS)
      : DEFAULT_CAMPUS_PHOTOS;

  return {
    schoolId: school.id,
    slug: school.slug ?? "",
    schoolName: school.name,
    displayName: settings?.display_name?.trim() || school.name,
    tagline: settings?.tagline?.trim() || DEFAULT_TAGLINE,
    primaryColor: settings?.primary_color?.trim() || DEFAULT_PRIMARY_COLOR,
    address: settings?.address?.trim() || school.address || "Visit our campus — address available on request.",
    phone: settings?.phone?.trim() || school.phone || "",
    logoUrl: settings?.logo_url || null,
    heroImageUrl: settings?.hero_image_url || DEFAULT_HERO_IMAGE,
    campusPhotos,
    statYears: settings?.stat_years?.trim() || DEFAULT_STAT_YEARS,
    statStudents: settings?.stat_students?.trim() || DEFAULT_STAT_STUDENTS,
    statRatio: settings?.stat_ratio?.trim() || DEFAULT_STAT_RATIO,
  };
}
