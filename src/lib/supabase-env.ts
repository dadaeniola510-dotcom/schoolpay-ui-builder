/**
 * Supabase client — reads URL and anon key from env vars delivered by the
 * platform-managed env file (/run/base44/app.env via compose env_file).
 *
 * Handles a common misconfiguration: if SUPABASE_URL is set to the dashboard
 * URL (https://supabase.com/dashboard/project/<ref>) instead of the project
 * API URL (https://<ref>.supabase.co), we extract the project ref and build
 * the correct URL.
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

const SUPABASE_URL = normalizeSupabaseUrl(
  (typeof process !== "undefined" && process.env?.["SUPABASE_URL"]) || "",
);

export const SUPABASE_ANON_KEY =
  (typeof process !== "undefined" && process.env?.["SUPABASE_ANON_KEY"]) || "";

export const supabaseApiUrl = SUPABASE_URL;

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
