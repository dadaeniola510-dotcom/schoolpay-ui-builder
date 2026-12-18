import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { canonicalOrigin, getSchoolPublicUrl } from "./lib/url";
import { renderErrorPage } from "./lib/error-page";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

/**
 * Production security headers applied to every response served by this entry
 * (SSR pages, API routes, the Paystack webhook, error pages). Static asset
 * responses are served by the Vercel CDN directly and do not pass through
 * here — they need no CSP (the document's CSP governs their use).
 *
 * The framework injects inline scripts (TanStack Router streaming barrier +
 * scroll restoration) and inline styles (Radix/Tailwind), so script-src and
 * style-src require 'unsafe-inline'. The remaining directives still add real
 * protection: connect-src limits data exfiltration, object-src blocks plugins,
 * frame-ancestors blocks clickjacking, base-uri locks <base>.
 */
const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.paystack.co https://*.paystack.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
};

// Security headers are a production concern only. In development the app is
// rendered inside the Base44 preview iframe and Vite's HMR client needs a
// permissive environment, so frame-ancestors/CSP must NOT be applied there.
const APPLY_SECURITY_HEADERS = process.env["NODE_ENV"] === "production";

function withSecurityHeaders(response: Response): Response {
  if (!APPLY_SECURITY_HEADERS) return response;
  // Clone so the body stays streamable; copy existing headers then add ours.
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

/**
 * Public XML sitemap. Only public marketing/auth routes are listed — no
 * authenticated dashboard, API, or internal routes. Every URL is built from
 * the canonical APP_URL origin so the sitemap never leaks a Vercel/Base44/
 * localhost host.
 */
async function buildSitemap(): Promise<Response> {
  const base = canonicalOrigin();
  const platformPaths = ["/", "/login", "/register-school", "/parent-signup", "/privacy", "/terms", "/delete-account"];
  const platformUrls = platformPaths.map((p) => `  <url><loc>${base}${p}</loc></url>`);
  // Public school homepages — one subdomain URL per school slug.
  const { listPublicSchoolSlugs } = await import("./lib/homepage.server");
  const slugs = await listPublicSchoolSlugs().catch(() => []);
  const schoolUrls = slugs.map((s) => `  <url><loc>${getSchoolPublicUrl(s)}</loc></url>`);
  const urls = [...platformUrls, ...schoolUrls].join("\n");
  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    `${urls}\n` +
    `</urlset>\n`;
  return new Response(xml, {
    status: 200,
    headers: { "content-type": "application/xml; charset=utf-8" },
  });
}

/**
 * Deployment health check: GET /api/health
 * Reports which environment settings are present (true/false only — values are
 * NEVER returned) and whether Supabase accepts the configured URL + anon key.
 * Safe to expose publicly; it exists so a misconfigured deploy can be diagnosed
 * in seconds instead of guessing from a blank page.
 */
async function buildHealth(): Promise<Response> {
  const has = (k: string) => Boolean(process.env[k] && String(process.env[k]).trim());
  const required = ["SUPABASE_URL", "SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "APP_URL"];
  const features: Record<string, string[]> = {
    payments: ["PAYSTACK_SECRET_KEY", "PAYSTACK_PUBLIC_KEY"],
    ai_assistant: ["INFERENCE_API_KEY"],
    ai_web_research: ["TAVILY_API_KEY"],
    email: ["RESEND_API_KEY", "RESEND_FROM_EMAIL"],
    inbound_email: ["RESEND_WEBHOOK_SECRET", "INBOUND_FORWARD_TO"],
  };
  const missingRequired = required.filter((k) => !has(k));
  const featureStatus = Object.fromEntries(
    Object.entries(features).map(([name, keys]) => [
      name,
      { ok: keys.every(has), missing: keys.filter((k) => !has(k)) },
    ]),
  );

  let supabase: { reachable: boolean; keyAccepted: boolean; note?: string } = {
    reachable: false,
    keyAccepted: false,
    note: "SUPABASE_URL or SUPABASE_ANON_KEY is missing",
  };
  if (has("SUPABASE_URL") && has("SUPABASE_ANON_KEY")) {
    try {
      const base = String(process.env["SUPABASE_URL"]).replace(/\/$/, "");
      const res = await fetch(`${base}/auth/v1/settings`, {
        headers: { apikey: String(process.env["SUPABASE_ANON_KEY"]) },
        signal: AbortSignal.timeout(4000),
      });
      supabase = {
        reachable: true,
        keyAccepted: res.ok,
        note: res.ok ? undefined : `Supabase answered HTTP ${res.status}: the URL or anon key is wrong`,
      };
    } catch {
      supabase = { reachable: false, keyAccepted: false, note: "Could not reach SUPABASE_URL" };
    }
  }

  const ok = missingRequired.length === 0 && supabase.keyAccepted;
  return new Response(
    JSON.stringify({ ok, missingRequired, supabase, features: featureStatus }, null, 2),
    {
      status: ok ? 200 : 503,
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
    },
  );
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      // Raw HTTP endpoints (this TanStack Start version has no file-based API
      // routes). Intercept before delegating to the app.
      const url = new URL(request.url);
      if (url.pathname === "/api/paystack-webhook" && request.method === "POST") {
        const { handlePaystackWebhook } = await import("./lib/paystack.server");
        return withSecurityHeaders(await handlePaystackWebhook(request));
      }
      // AI Study Assistant — streaming chat (Gemini, or legacy DeepSeek via Dahl).
      // The API key stays server-side; only text deltas reach the browser.
      if (url.pathname === "/api/ai/chat" && request.method === "POST") {
        const { handleAiChat } = await import("./lib/ai-assistant.server");
        return withSecurityHeaders(await handleAiChat(request));
      }
      // Staff AI Assistant (Principal / Owner / Teacher) — streaming chat.
      if (url.pathname === "/api/ai/staff-chat" && request.method === "POST") {
        const { handleStaffAiChat } = await import("./lib/staff-ai.server");
        return withSecurityHeaders(await handleStaffAiChat(request));
      }
      // Resend inbound email webhook — receives email.received events.
      if (url.pathname === "/api/webhooks/resend/inbound" && request.method === "POST") {
        const { handleResendInboundWebhook } = await import("./lib/resend-inbound.server");
        return withSecurityHeaders(await handleResendInboundWebhook(request));
      }
      if (url.pathname === "/api/health" && request.method === "GET") {
        return withSecurityHeaders(await buildHealth());
      }
      // Public sitemap — generated from the canonical APP_URL origin.
      if (url.pathname === "/sitemap.xml" && request.method === "GET") {
        return withSecurityHeaders(await buildSitemap());
      }

      const handler = await getServerEntry();

      // School subdomain routing is handled by the index route's loader
      // (getSubdomainSchoolServer), which detects the subdomain from the
      // request Host header and renders the school homepage at "/" directly —
      // no URL rewrite, so SSR and client-side hydration stay in sync.

      const response = await handler.fetch(request, env, ctx);
      return withSecurityHeaders(await normalizeCatastrophicSsrResponse(response));
    } catch (error) {
      console.error(error);
      return withSecurityHeaders(
        new Response(renderErrorPage(), {
          status: 500,
          headers: { "content-type": "text/html; charset=utf-8" },
        }),
      );
    }
  },
};
