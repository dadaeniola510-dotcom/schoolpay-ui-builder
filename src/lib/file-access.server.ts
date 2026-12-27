/**
 * Private file access. Notes, homework photos and shared-library files live in private buckets;
 * this hands out a 1-hour signed link after checking the viewer belongs to the file's school.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireAuth } from "./auth-guard.server";

function svc() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  return createClient(m ? `https://${m[1]}.supabase.co` : url, key, { auth: { persistSession: false } });
}

const PRIVATE = ["school-notes", "homework-files", "shared-library"];

export function parseStorageUrl(url: string): { bucket: string; path: string } | null {
  const m = url.match(/\/storage\/v1\/object\/(?:public|sign)\/([^/]+)\/([^?]+)/);
  if (!m) return null;
  return { bucket: m[1]!, path: decodeURIComponent(m[2]!) };
}

export const getSignedFileUrlServer = createServerFn({ method: "POST" })
  .validator((input: { url: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true; url: string } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const parsed = parseStorageUrl(data.url ?? "");
    if (!parsed || !PRIVATE.includes(parsed.bucket)) return { ok: true, url: data.url }; // not one of ours / still public
    const sb = svc();

    if (parsed.bucket !== "shared-library") {
      const fileSchool = parsed.path.split("/")[0] ?? "";
      let allowed = auth.user.schoolId === fileSchool || auth.user.role === "super_admin" || auth.user.role === "admin";
      if (!allowed) {
        // Parents have no school on their role: allow when they have a child in that school.
        const { data: kid } = await sb
          .from("pupils")
          .select("id")
          .eq("school_id", fileSchool)
          .or(`parent_id.eq.${auth.user.userId},student_user_id.eq.${auth.user.userId}`)
          .limit(1);
        allowed = !!kid && kid.length > 0;
      }
      if (!allowed) return { ok: false, error: "You do not have access to this file." };
    }
    const { data: signed, error } = await sb.storage.from(parsed.bucket).createSignedUrl(parsed.path, 3600);
    if (error || !signed) return { ok: false, error: "Could not open this file." };
    return { ok: true, url: signed.signedUrl };
  });
