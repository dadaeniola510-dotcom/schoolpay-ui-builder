/**
 * Low-level service-role DB access for school branding.
 *
 * Centralises the Supabase service client + the (settings row + minimal
 * school fields) join so the branding server functions stay focused on
 * validation and authorization.
 */
import { createClient } from "@supabase/supabase-js";

import type { SchoolHomepageSettingsRow } from "./school-homepage";

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

export type BrandingRow = {
  settings: (SchoolHomepageSettingsRow & {
    secondary_color: string | null;
    accent_color: string | null;
    background_color: string | null;
    text_color: string | null;
    school_motto: string | null;
    favicon_url: string | null;
    branding_enabled: boolean | null;
    show_powered_by: boolean | null;
  }) | null;
  school_name: string;
  school_logo_url: string | null;
  school_plan: string | null;
};

/** Fetch the branding settings row + the school's name/logo/plan for one school. */
export async function getSchoolHomepageSettingsRow(schoolId: string): Promise<BrandingRow | null> {
  const sb = svcClient();
  const [settingsRes, schoolRes] = await Promise.all([
    sb.from("school_homepage_settings").select("*").eq("school_id", schoolId).maybeSingle(),
    sb.from("schools").select("name, logo_url, plan").eq("id", schoolId).maybeSingle(),
  ]);
  if (schoolRes.error || !schoolRes.data) return null;
  return {
    settings: (settingsRes.data as BrandingRow["settings"]) ?? null,
    school_name: schoolRes.data.name ?? "",
    school_logo_url: schoolRes.data.logo_url ?? null,
    school_plan: schoolRes.data.plan ?? null,
  };
}

export type BrandingUpdate = {
  display_name: string;
  primary_color: string;
  secondary_color: string | null;
  accent_color: string;
  background_color: string | null;
  text_color: string | null;
  school_motto: string | null;
  logo_url: string | null;
  favicon_url: string | null;
  branding_enabled: boolean;
  show_powered_by: boolean;
};

/** Upsert the branding row for one school. Returns true on success. */
export async function upsertBrandingRow(
  schoolId: string,
  update: BrandingUpdate,
): Promise<boolean> {
  const sb = svcClient();
  const row = {
    school_id: schoolId,
    display_name: update.display_name,
    primary_color: update.primary_color,
    secondary_color: update.secondary_color,
    accent_color: update.accent_color,
    background_color: update.background_color,
    text_color: update.text_color,
    school_motto: update.school_motto,
    logo_url: update.logo_url,
    favicon_url: update.favicon_url,
    branding_enabled: update.branding_enabled,
    show_powered_by: update.show_powered_by,
    updated_at: new Date().toISOString(),
  };
  const { error } = await sb
    .from("school_homepage_settings")
    .upsert(row, { onConflict: "school_id" });
  return !error;
}

/** Fetch the school's plan (for plan-gating the white-label attribution). */
export async function getSchoolPlan(schoolId: string): Promise<string | null> {
  const sb = svcClient();
  const { data } = await sb.from("schools").select("plan").eq("id", schoolId).maybeSingle();
  return data?.plan ?? null;
}
