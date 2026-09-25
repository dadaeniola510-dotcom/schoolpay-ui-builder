/**
 * Canonical application URL helper + school subdomain architecture.
 *
 * Production absolute URLs (canonical <link>, Open Graph url, invite links,
 * public share URLs) are built from the trusted `APP_URL` environment value —
 * never from the request `Host` header or `window.location.origin`, which are
 * attacker-influencable and would enable host-header URL poisoning.
 *
 * `APP_URL` is a public configuration value (not a secret): the site's
 * canonical origin, e.g. `https://schoolpaylite.com.ng`. It reaches the browser
 * bundle via Vite `define` (vite.config.ts) and is read at runtime by server
 * functions via `process.env["APP_URL"]`. Server-only secrets
 * (service-role key, Paystack secret, Gemini key, DB password) are NEVER
 * referenced here.
 *
 * School public homepages live on their own subdomain:
 *   https://{school-slug}.schoolpaylite.com.ng
 * The slug is extracted from the request host SERVER-SIDE (and only for tenant
 * resolution — never to generate URLs sent to users). See extractSchoolSubdomain.
 */

function stripTrailingSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

/** Raw APP_URL value with no trailing slash, or "" when unset. */
export function appUrl(): string {
  return stripTrailingSlash(process.env["APP_URL"] ?? "");
}

/** The bare apex domain derived from APP_URL, e.g. "schoolpaylite.com.ng". "" when unset (dev). */
export function appDomain(): string {
  try {
    const u = appUrl();
    return u ? new URL(u).hostname.replace(/^www\./, "") : "";
  } catch {
    return "";
  }
}

/**
 * Trusted canonical origin. In production (APP_URL set) this is the canonical
 * domain. In development (APP_URL unset) it falls back to the current browser
 * origin purely for local convenience — production MUST set APP_URL.
 */
export function canonicalOrigin(): string {
  const url = appUrl();
  if (url) {
    // Ensure the URL has a protocol. If APP_URL is set without a scheme
    // (e.g. "schoolpaylite.com.ng" instead of "https://schoolpaylite.com.ng"),
    // a protocol-less value passed to third parties (Supabase redirect,
    // Paystack callback) gets resolved against the third party's own domain,
    // producing broken URLs like "https://<project>.supabase.co/schoolpaylite.com.ng".
    if (!/^https?:\/\//i.test(url)) return `https://${url}`;
    return url;
  }
  if (typeof window !== "undefined") return stripTrailingSlash(window.location.origin);
  return "";
}

/**
 * Build an absolute canonical URL from an app-relative path.
 * Guarantees no duplicate slashes: `canonicalUrl("/login")` →
 * `https://schoolpaylite.com.ng/login`.
 */
export function canonicalUrl(path: string = "/"): string {
  const origin = canonicalOrigin();
  const clean = path.startsWith("/") ? path : `/${path}`;
  return `${origin}${clean}`;
}

/** Platform subdomains reserved for the app itself — never assignable as a school slug. */
export const RESERVED_SUBDOMAINS = new Set([
  "www",
  "app",
  "admin",
  "api",
  "auth",
  "login",
  "dashboard",
  "mail",
  "support",
  "help",
  "status",
  "cdn",
  "static",
]);

export function isReservedSubdomain(slug: string): boolean {
  return RESERVED_SUBDOMAINS.has(slug.toLowerCase());
}

/** Valid school slug: lowercase letters/digits/hyphens, 2-63 chars, no leading/trailing hyphen, no dot. */
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,61}[a-z0-9]$/;
export function isValidSlug(slug: string): boolean {
  return SLUG_RE.test(slug);
}

/**
 * Canonical public URL for a school's homepage: https://{slug}.schoolpaylite.com.ng
 * In dev (no APP_URL) falls back to the path-based route so the page still resolves.
 */
export function getSchoolPublicUrl(slug: string): string {
  const s = (slug ?? "").trim().toLowerCase();
  const domain = appDomain();
  if (domain && isValidSlug(s)) return `https://${s}.${domain}`;
  return canonicalUrl(`/s/${s}`);
}

/**
 * SERVER-SIDE ONLY: extract a school slug from the request Host header, strictly
 * validated against *.{appDomain}. Used ONLY for tenant resolution — never to
 * generate URLs sent to users. Returns null for the root domain, www, reserved
 * subdomains, invalid formats, or when APP_URL is unset (dev/preview).
 */
export function extractSchoolSubdomain(host: string): string | null {
  const domain = appDomain();
  if (!domain) return null; // dev/preview — no canonical domain to match against
  const h = ((host || "").split(":")[0] ?? "").toLowerCase();
  if (!h.endsWith("." + domain)) return null;
  const sub = h.slice(0, h.length - domain.length - 1);
  if (!sub || sub.includes(".")) return null; // root domain or deeper subdomain
  if (isReservedSubdomain(sub)) return null;
  if (!isValidSlug(sub)) return null;
  return sub;
}
