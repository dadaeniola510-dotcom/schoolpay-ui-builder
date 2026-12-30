/**
 * White-label branding components for the authenticated dashboards.
 *
 * - BrandingScope: injects the school's CSS-variable theme onto a wrapper,
 *   updates document.title + favicon, and renders children. Scope is the
 *   dashboard subtree so public/login pages keep the platform theme.
 * - SchoolBrandMark: the sidebar/header brand (school logo + name, or the
 *   SchoolPay Lite mark when branding is disabled/unavailable).
 * - PoweredByFooter: subtle "Powered by SchoolPay Lite" attribution, plan-gated.
 */
import { useEffect, type CSSProperties, type ReactNode } from "react";
import { GraduationCap } from "lucide-react";

import { useSchoolBranding } from "@/lib/branding-hooks";
import { brandingCssVars, shouldShowPoweredBy, type SchoolBranding } from "@/lib/branding";
import { VerifiedBadge } from "@/components/brand/VerifiedBadge";
import { cn } from "@/lib/utils";

/** Injects the school theme onto its subtree and syncs title/favicon. */
export function BrandingScope({
  children,
  roleLabel,
  className,
}: {
  children: ReactNode;
  /** Portal/role suffix for the browser title, e.g. "Parent Portal". */
  roleLabel?: string;
  className?: string;
}) {
  const { branding } = useSchoolBranding();
  const vars = branding ? brandingCssVars(branding) : {};

  // Update document title + favicon to the school's identity.
  useEffect(() => {
    if (!branding) return;
    if (roleLabel) {
      document.title = `${branding.displayName} | ${roleLabel}`;
    }
    if (branding.faviconUrl) {
      let link = document.querySelector<HTMLLinkElement>('link[rel="icon"][data-school]');
      if (!link) {
        link = document.createElement("link");
        link.rel = "icon";
        link.setAttribute("data-school", "1");
        document.head.appendChild(link);
      }
      link.href = branding.faviconUrl;
    }
  }, [branding, roleLabel]);

  return (
    <div className={className} style={vars as CSSProperties}>
      {children}
    </div>
  );
}

/** The school's brand mark for the sidebar/header. */
export function SchoolBrandMark({
  branding,
  subtitle,
  className,
}: {
  branding: SchoolBranding | null;
  subtitle?: string;
  className?: string;
}) {
  // No branding yet (loading) or branding disabled → platform mark.
  if (!branding || !branding.brandingEnabled) {
    return (
      <div className={cn("flex items-center gap-3", className)}>
        <VerifiedBadge size={30} tone="gold" />
        <div className="leading-tight">
          <div className="font-display text-[15px] font-semibold tracking-tight">
            SchoolPay <span className="text-gold">Lite</span>
          </div>
          {subtitle ? (
            <div className="text-[11px] uppercase tracking-[0.16em] opacity-65">{subtitle}</div>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className={cn("flex items-center gap-3", className)}>
      {branding.logoUrl ? (
        <img
          src={branding.logoUrl}
          alt={`${branding.displayName} logo`}
          className="size-8 shrink-0 rounded-lg object-contain"
        />
      ) : (
        <span
          className="grid size-8 shrink-0 place-items-center rounded-lg"
          style={{ background: "var(--brass-gold)", color: "var(--ink-navy)" }}
        >
          <GraduationCap className="size-4" />
        </span>
      )}
      <div className="min-w-0 leading-tight">
        <div className="truncate font-display text-[15px] font-semibold tracking-tight">
          {branding.displayName}
        </div>
        {subtitle ? (
          <div className="truncate text-[11px] uppercase tracking-[0.16em] opacity-65">{subtitle}</div>
        ) : null}
      </div>
    </div>
  );
}

/** Subtle "Powered by SchoolPay Lite" attribution, plan-gated. */
export function PoweredByFooter({
  branding,
  className,
}: {
  branding: SchoolBranding | null;
  className?: string;
}) {
  if (!branding || !shouldShowPoweredBy(branding)) return null;
  return (
    <div className={cn("text-center text-[10px] tracking-wide opacity-50", className)}>
      Powered by SchoolPay Lite
    </div>
  );
}
