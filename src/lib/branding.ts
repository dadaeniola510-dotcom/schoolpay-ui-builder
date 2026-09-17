/**
 * Shared white-label branding types, defaults and resolver.
 *
 * One branding record per school lives in `school_homepage_settings` (extended
 * by migration 0024). `resolveSchoolBranding()` merges the school row (the
 * canonical name) with the branding settings over the platform defaults, and
 * produces the CSS-variable map that `BrandingScope` injects into the
 * dashboard subtree.
 *
 * The schools.name column is the source of truth for the school name;
 * settings.display_name overrides it for display only.
 */
import type { SchoolRow } from "./supabase-data";
import type { SchoolHomepageSettingsRow } from "./school-homepage";

/* ------------------------------------------------------------------ */
/* Platform defaults (the SchoolPay Lite theme)                        */
/* ------------------------------------------------------------------ */

/** Hex fallback colours — match the oklch tokens in styles.css. */
export const DEFAULT_PRIMARY = "#12213b"; // ink-navy
export const DEFAULT_SECONDARY = "#1f4d3d"; // deep-emerald
export const DEFAULT_ACCENT = "#b8935b"; // brass-gold
export const DEFAULT_BACKGROUND = "#f7f4ec"; // parchment
export const DEFAULT_TEXT = "#12213b"; // ink-navy

export const DEFAULT_MOTTO = "";

/* ------------------------------------------------------------------ */
/* Types                                                              */
/* ------------------------------------------------------------------ */

export type SchoolBranding = {
  schoolId: string;
  schoolName: string;
  /** Display name (settings override or the canonical school name). */
  displayName: string;
  logoUrl: string | null;
  faviconUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  textColor: string;
  motto: string;
  brandingEnabled: boolean;
  showPoweredBy: boolean;
  /** Plan tier — gates the "hide Powered-by" option (white-label = paid). */
  plan: string | null;
  /** Contrast-safe foreground for the primary colour (sidebar/buttons). */
  onPrimary: string;
  /** Contrast-safe foreground for the accent colour. */
  onAccent: string;
  /** Slightly-lightened primary for sidebar-accent / soft surfaces. */
  primarySoft: string;
};

/** A flat CSSProperties map of the brand tokens to inject on a subtree. */
export type BrandingCssVars = Record<string, string>;

/* ------------------------------------------------------------------ */
/* Colour helpers                                                     */
/* ------------------------------------------------------------------ */

function clampHex(h: string): string {
  let v = (h ?? "").trim();
  if (!v.startsWith("#")) v = `#${v}`;
  if (!/^#[0-9a-fA-F]{6}$/.test(v)) return "";
  return v.toLowerCase();
}

/** Validates a hex colour; returns null if invalid. */
export function validHex(h: string | null | undefined): string | null {
  if (!h) return null;
  const c = clampHex(h);
  return c || null;
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

/** WCAG relative luminance for a hex colour. */
function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  const toLin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

/** Returns a contrast-safe foreground (#fff or near-black) for a background. */
export function contrastOn(hex: string): string {
  return luminance(hex) > 0.45 ? "#12213b" : "#ffffff";
}

/** Lighten a hex colour by mixing with white at a given ratio (0–1). */
export function lighten(hex: string, ratio: number): string {
  const [r, g, b] = hexToRgb(hex);
  const mix = (c: number) => Math.round(c + (255 - c) * ratio);
  return `#${[mix(r), mix(g), mix(b)]
    .map((c) => c.toString(16).padStart(2, "0"))
    .join("")}`;
}

/* ------------------------------------------------------------------ */
/* Resolver                                                           */
/* ------------------------------------------------------------------ */

/**
 * Merge school + branding settings over platform defaults.
 * `plan` comes from the school row and gates white-label attribution.
 */
export function resolveSchoolBranding(
  school: Pick<SchoolRow, "id" | "name" | "logo_url" | "plan">,
  settings: (SchoolHomepageSettingsRow & {
    secondary_color?: string | null;
    accent_color?: string | null;
    background_color?: string | null;
    text_color?: string | null;
    school_motto?: string | null;
    favicon_url?: string | null;
    branding_enabled?: boolean | null;
    show_powered_by?: boolean | null;
  }) | null,
): SchoolBranding {
  const primaryColor = validHex(settings?.primary_color) ?? DEFAULT_PRIMARY;
  const secondaryColor = validHex(settings?.secondary_color) ?? DEFAULT_SECONDARY;
  const accentColor = validHex(settings?.accent_color) ?? DEFAULT_ACCENT;
  const backgroundColor = validHex(settings?.background_color) ?? DEFAULT_BACKGROUND;
  const textColor = validHex(settings?.text_color) ?? DEFAULT_TEXT;

  const brandingEnabled = settings?.branding_enabled ?? true;
  // show_powered_by defaults true; premium tiers may hide it (enforced server-side).
  const showPoweredBy = settings?.show_powered_by ?? true;

  const displayName = (settings?.display_name?.trim() || school.name).slice(0, 80);
  const logoUrl = settings?.logo_url || school.logo_url || null;
  const faviconUrl = settings?.favicon_url || null;
  const motto = (settings?.school_motto?.trim() || "").slice(0, 140);

  return {
    schoolId: school.id,
    schoolName: school.name,
    displayName,
    logoUrl,
    faviconUrl,
    primaryColor,
    secondaryColor,
    accentColor,
    backgroundColor,
    textColor,
    motto,
    brandingEnabled,
    showPoweredBy,
    plan: school.plan ?? null,
    onPrimary: contrastOn(primaryColor),
    onAccent: contrastOn(accentColor),
    primarySoft: lighten(primaryColor, 0.12),
  };
}

/**
 * Builds the CSS-variable override map for a branding config.
 * When branding is disabled, returns an empty map (platform theme untouched).
 *
 * These map onto the existing design tokens so the whole design system
 * (sidebar, buttons, links, active states, rings) inherits the school's
 * colours without per-component changes.
 */
export function brandingCssVars(b: SchoolBranding): BrandingCssVars {
  if (!b.brandingEnabled) return {};
  const vars: Record<string, string> = {
    "--ink-navy": b.primaryColor,
    "--navy": b.primaryColor,
    "--ink": b.primaryColor,
    "--ink-navy-soft": b.primarySoft,
    "--ink-navy-foreground": b.onPrimary,
    "--navy-foreground": b.onPrimary,
    "--brass-gold": b.accentColor,
    "--gold": b.accentColor,
    "--brass": b.accentColor,
    "--brass-gold-soft": lighten(b.accentColor, 0.55),
    "--gold-soft": lighten(b.accentColor, 0.55),
    "--deep-emerald": b.secondaryColor,
    "--emerald": b.secondaryColor,
    "--accent": b.accentColor,
    "--accent-foreground": b.onAccent,
    "--ring": b.accentColor,
    "--sidebar": b.primaryColor,
    "--sidebar-foreground": b.onPrimary,
    "--sidebar-primary": b.accentColor,
    "--sidebar-primary-foreground": b.onAccent,
    "--sidebar-accent": b.primarySoft,
    "--sidebar-accent-foreground": b.onPrimary,
    "--sidebar-ring": b.accentColor,
    "--primary": b.primaryColor,
    "--primary-foreground": b.onPrimary,
    "--background": b.backgroundColor,
    "--parchment": b.backgroundColor,
    "--parchment-deep": lighten(b.backgroundColor, -0.03 < 0 ? 0 : 0.02),
    "--foreground": b.textColor,
  };
  return vars;
}

/**
 * Whether the school's plan tier permits hiding the "Powered by" attribution
 * (white-label). Lower tiers always show it. Returns false for unknown/free.
 */
export function planAllowsWhiteLabel(plan: string | null | undefined): boolean {
  const p = (plan ?? "").toLowerCase();
  // Medium, Large and Custom are premium tiers that may hide the watermark.
  return ["medium", "large", "custom"].includes(p);
}

/** Effective "show Powered by" — plan gate AND the school's preference. */
export function shouldShowPoweredBy(b: SchoolBranding): boolean {
  if (!planAllowsWhiteLabel(b.plan)) return true; // lower tiers must show it
  return b.showPoweredBy;
}
