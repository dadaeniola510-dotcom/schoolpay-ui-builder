/**
 * Supabase client env — URL and anon key are injected at build time by Vite's
 * `define` (see vite.config.ts) so they reach the browser bundle. On the
 * server (SSR / server functions) `process.env` is natively available.
 *
 * The anon key is public by design (protected by RLS). The service-role key
 * is never referenced here — it lives only in `*.server.ts` files.
 */

function normalizeSupabaseUrl(raw: string): string {
  if (!raw) return "";
  // Already a project API URL
  if (/^https:\/\/[a-z0-9]+\.supabase\.(co|in|net)$/.test(raw)) return raw;
  // Dashboard URL: extract project ref
  const m = raw.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  if (m) return `https://${m[1]}.supabase.co`;
  return raw.replace(/\/$/, "");
}

export const supabaseApiUrl = normalizeSupabaseUrl(
  process.env["SUPABASE_URL"] || "",
);

export const SUPABASE_ANON_KEY = process.env["SUPABASE_ANON_KEY"] || "";

export const isSupabaseConfigured = Boolean(supabaseApiUrl && SUPABASE_ANON_KEY);
