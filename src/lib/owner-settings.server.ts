/**
 * Owner-only server functions for school settings.
 *
 * The previous implementation built a Supabase client with the
 * SUPABASE_SERVICE_ROLE_KEY directly inside the browser component — which
 * leaked the service-role key to the client. These server functions move that
 * work server-side so the key never leaves the server.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireAuth } from "./auth-guard.server";

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

function rawRole(role: string): string {
  return role === "finance_staff" ? "finance" : role;
}

/** Owner-only: toggle whether the principal may manage school fees. */
export const setPrincipalFeeAccessServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string; enabled: boolean }) => input)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    if (!auth.user.schoolId || auth.user.schoolId !== data.schoolId) {
      return { ok: false, error: "You do not have access to this school." };
    }
    if (rawRole(auth.user.role) !== "owner") {
      return { ok: false, error: "Only the school owner can change this setting." };
    }
    const sb = svcClient();
    const { error } = await sb
      .from("schools")
      .update({ principal_fee_access: data.enabled })
      .eq("id", data.schoolId);
    if (error) {
      // Column may not exist yet (migration 0002 not applied).
      if (/principal_fee_access|Could not find/.test(error.message)) {
        return {
          ok: false,
          error: "This setting requires migration 0002 to be applied first. Run it in the Supabase SQL editor.",
        };
      }
      return { ok: false, error: error.message };
    }
    return { ok: true };
  });
