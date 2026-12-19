/**
 * Server function to seed the default Nigerian class structure into the
 * `classes` table for a school. Uses the service-role key (bypasses RLS).
 *
 * Called automatically when a school is approved (see approve.server.ts) and
 * also callable from the client when a school has no classes yet (e.g. schools
 * approved before this feature existed).
 *
 * Idempotent: skips classes that already exist for the school by name.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireAuth } from "./auth-guard.server";
import { defaultClassesFor } from "./default-classes";

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

export type SeedClassesResult =
  | { ok: true; inserted: number }
  | { ok: false; error: string };

/**
 * Seeds default classes for a school. Returns the number of rows inserted
 * (0 if all already existed). Safe to call repeatedly.
 * Sets campus_id to the school's Main Campus if the column exists.
 */
export async function seedDefaultClasses(schoolId: string): Promise<SeedClassesResult> {
  const sb = svcClient();

  // Fetch existing class names for this school to avoid duplicates
  const { data: existing, error: fetchError } = await sb
    .from("classes")
    .select("name")
    .eq("school_id", schoolId);
  if (fetchError) return { ok: false, error: fetchError.message };

  const existingNames = new Set((existing ?? []).map((r: { name: string }) => r.name));
  const { data: schoolRow } = await sb.from("schools").select("school_type").eq("id", schoolId).maybeSingle();
  const toInsert = defaultClassesFor((schoolRow as any)?.school_type).filter((c) => !existingNames.has(c.name));

  if (toInsert.length === 0) return { ok: true, inserted: 0 };

  // Look up the school's Main Campus (may not exist if migration not applied yet)
  let campusId: string | null = null;
  const { data: campus } = await sb
    .from("campuses")
    .select("id")
    .eq("school_id", schoolId)
    .eq("is_main_campus", true)
    .is("archived_at", null)
    .maybeSingle();
  if (campus) campusId = campus.id;

  const rows = toInsert.map((c) => ({
    school_id: schoolId,
    name: c.name,
    level: c.level,
    campus_id: campusId,
    // teacher_id is null — assigned later by the principal
  }));

  const { error: insertError } = await sb.from("classes").insert(rows);
  if (insertError) return { ok: false, error: insertError.message };

  return { ok: true, inserted: toInsert.length };
}

/** Client-callable server function wrapper. */
export const seedDefaultClassesServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string }) => input)
  .handler(async ({ data }): Promise<SeedClassesResult> => {
    // Only the school's own staff (or a platform admin) may seed its classes.
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const platform = ["super_admin", "admin"].includes(auth.user.role);
    if (!platform && auth.user.schoolId !== data.schoolId) return { ok: false, error: "You do not have access to this school." };
    return seedDefaultClasses(data.schoolId);
  });
