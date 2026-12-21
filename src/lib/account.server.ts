/** Signed-in user changes their own password (current password is checked first). */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireAuth } from "./auth-guard.server";

function apiUrl(): string {
  const url = process.env["SUPABASE_URL"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  return m ? `https://${m[1]}.supabase.co` : url;
}

export const changeMyPasswordServer = createServerFn({ method: "POST" })
  .validator((input: { current: string; next: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    if (!data.current) return { ok: false, error: "Enter your current password." };
    if ((data.next ?? "").length < 8) return { ok: false, error: "The new password must be at least 8 characters." };
    if (data.next === data.current) return { ok: false, error: "Choose a password different from the current one." };

    // 1. Check the current password.
    const anon = process.env["SUPABASE_ANON_KEY"] ?? process.env["SUPABASE_PUBLISHABLE_KEY"] ?? "";
    const probe = createClient(apiUrl(), anon, { auth: { persistSession: false } });
    const { error: signErr } = await probe.auth.signInWithPassword({ email: auth.user.email, password: data.current });
    if (signErr) return { ok: false, error: "Your current password is not correct." };

    // 2. Set the new one.
    const admin = createClient(apiUrl(), process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "", { auth: { persistSession: false } });
    const { error } = await admin.auth.admin.updateUserById(auth.user.userId, { password: data.next });
    if (error) return { ok: false, error: "Could not update the password. Please try again." };
    return { ok: true };
  });
