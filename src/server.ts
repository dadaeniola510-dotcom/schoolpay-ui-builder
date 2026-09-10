import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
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
      // AI Study Assistant — streaming chat (Gemini). The API key stays
      // server-side; only text deltas + sources reach the browser.
      if (url.pathname === "/api/ai/chat" && request.method === "POST") {
        const { handleAiChat } = await import("./lib/ai-assistant.server");
        return withSecurityHeaders(await handleAiChat(request));
      }

      const handler = await getServerEntry();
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
