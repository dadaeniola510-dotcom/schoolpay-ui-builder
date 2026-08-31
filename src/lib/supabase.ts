import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { SUPABASE_ANON_KEY, supabaseApiUrl, isSupabaseConfigured } from "./supabase-env";

/**
 * Lazily-created singleton Supabase client. On the server (SSR) env vars may
 * not be present — we return null and the auth context falls back to a
 * logged-out state instead of crashing.
 */
let _client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (_client) return _client;
  _client = createClient(supabaseApiUrl, SUPABASE_ANON_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  return _client;
}

export { isSupabaseConfigured, supabaseApiUrl };
