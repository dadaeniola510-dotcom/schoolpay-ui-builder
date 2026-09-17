/**
 * Server functions for white-label school branding.
 *
 * - getSchoolBrandingServer: authenticated — returns branding for the CALLER'S
 *   own school only (requireAuth + schoolId match). A user from School A can
 *   never receive School B's branding.
 * - saveSchoolBrandingServer: owner/principal only (requireSchoolAdmin), same
 *   school. Validates hex colours, motto length, and plan-gates the
 *   "hide Powered-by" white-label option.
 *
 * Branding lives in the existing school_homepage_settings table (extended by
 * migration 0024) so there is one record per school and no duplicate entity.
 * Image uploads reuse uploadSchoolHomepageImageServer (same bucket, same
 * school-admin guard).
 */
import { createServerFn } from "@tanstack/react-start";

import { requireAuth, requireSchoolAdmin } from "./auth-guard.server";
import { getSchoolHomepageSettingsRow, upsertBrandingRow, getSchoolPlan } from "./branding-db.server";
import { resolveSchoolBranding, planAllowsWhiteLabel } from "./branding";
import type { SchoolBranding } from "./branding";

/* ------------------------------------------------------------------ */
/* Read (authenticated, own school only)                                */
/* ------------------------------------------------------------------ */

export const getSchoolBrandingServer = createServerFn({ method: "GET" })
  .handler(async (): Promise<{ ok: true; branding: SchoolBranding } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return auth;
    if (!auth.user.schoolId) return { ok: false, error: "No school assigned to your account." };

    const row = await getSchoolHomepageSettingsRow(auth.user.schoolId);
    const branding = resolveSchoolBranding(
      // requireAuth doesn't return the full school row; fetch minimal fields.
      // getSchoolHomepageSettingsRow already joins what we need via the school.
      { id: auth.user.schoolId, name: row?.school_name ?? "", logo_url: row?.school_logo_url ?? null, plan: row?.school_plan ?? null },
      row?.settings ?? null,
    );
    return { ok: true, branding };
  });

/* ------------------------------------------------------------------ */
/* Save (owner / principal, same school)                               */
/* ------------------------------------------------------------------ */

export type SaveBrandingInput = {
  displayName: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  textColor: string;
  motto: string;
  logoUrl: string | null;
  faviconUrl: string | null;
  brandingEnabled: boolean;
  showPoweredBy: boolean;
};

export type SaveBrandingResult =
  | { ok: true; branding: SchoolBranding }
  | { ok: false; error: string };

const HEX = /^#[0-9a-fA-F]{6}$/;

function checkColor(label: string, v: string): string | null {
  const c = (v ?? "").trim().toLowerCase();
  if (!c) return null; // optional → resolver applies defaults
  if (!HEX.test(c)) throw new Error(`${label} must be a hex value like #6366f1.`);
  return c;
}

export const saveSchoolBrandingServer = createServerFn({ method: "POST" })
  .validator((input: SaveBrandingInput) => input)
  .handler(async ({ data }): Promise<SaveBrandingResult> => {
    // requireAuth first to get the caller's schoolId, then requireSchoolAdmin
    // to enforce owner/principal + same-school.
    const auth = await requireAuth();
    if (!auth.ok) return auth;
    const schoolId = auth.user.schoolId;
    if (!schoolId) return { ok: false, error: "No school assigned to your account." };

    const admin = await requireSchoolAdmin(schoolId);
    if (!admin.ok) return admin;

    // --- validate -----------------------------------------------------
    const displayName = data.displayName.trim().slice(0, 80);
    if (!displayName) return { ok: false, error: "School name is required." };

    let primaryColor: string;
    let secondaryColor: string | null;
    let accentColor: string;
    let backgroundColor: string | null;
    let textColor: string | null;
    try {
      primaryColor = checkColor("Primary colour", data.primaryColor) ?? "";
      secondaryColor = checkColor("Secondary colour", data.secondaryColor);
      accentColor = checkColor("Accent colour", data.accentColor) ?? "";
      backgroundColor = checkColor("Background colour", data.backgroundColor);
      textColor = checkColor("Text colour", data.textColor);
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
    if (!primaryColor) primaryColor = "#12213b";
    if (!accentColor) accentColor = "#b8935b";
    const motto = data.motto.trim().slice(0, 140);

    const SAFE_URL = /^https:\/\/\S+$/i;
    if (data.logoUrl && !SAFE_URL.test(data.logoUrl))
      return { ok: false, error: "Logo URL is invalid." };
    if (data.faviconUrl && !SAFE_URL.test(data.faviconUrl))
      return { ok: false, error: "Favicon URL is invalid." };

    // Plan-gate the white-label (hide Powered-by) option. Lower tiers cannot
    // hide attribution regardless of the submitted value.
    const plan = await getSchoolPlan(schoolId);
    const showPoweredBy = planAllowsWhiteLabel(plan) ? data.showPoweredBy : true;

    // --- upsert -------------------------------------------------------
    const saved = await upsertBrandingRow(schoolId, {
      display_name: displayName,
      primary_color: primaryColor,
      secondary_color: secondaryColor,
      accent_color: accentColor,
      background_color: backgroundColor,
      text_color: textColor,
      school_motto: motto || null,
      logo_url: data.logoUrl,
      favicon_url: data.faviconUrl,
      branding_enabled: data.brandingEnabled,
      show_powered_by: showPoweredBy,
    });

    if (!saved) return { ok: false, error: "Failed to save branding." };

    // Re-read the school to resolve plan for the response.
    const row = await getSchoolHomepageSettingsRow(schoolId);
    const branding = resolveSchoolBranding(
      { id: schoolId, name: row?.school_name ?? displayName, logo_url: row?.school_logo_url ?? null, plan: row?.school_plan ?? null },
      row?.settings ?? null,
    );
    return { ok: true, branding };
  });
