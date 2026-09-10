/**
 * Canonical application URL helper.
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
 */

function stripTrailingSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

/** Raw APP_URL value with no trailing slash, or "" when unset. */
export function appUrl(): string {
  return stripTrailingSlash(process.env["APP_URL"] ?? "");
}

/**
 * Trusted canonical origin. In production (APP_URL set) this is the canonical
 * domain. In development (APP_URL unset) it falls back to the current browser
 * origin purely for local convenience — production MUST set APP_URL.
 */
export function canonicalOrigin(): string {
  const url = appUrl();
  if (url) return url;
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
