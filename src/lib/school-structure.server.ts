/**
 * Server functions for the School Structure & Leadership settings page.
 *
 * Owner-only: get/set the school_type ('primary' | 'secondary' | 'combined')
 * and the multi_campus_enabled UI toggle.
 *
 * Both settings are persisted in the schools table (migration 0030). The
 * multi_campus_enabled switch is a UI/UX convenience — it is NOT an
 * authorization boundary. RLS policies enforce data isolation regardless
 * of this flag. Toggling it OFF does not delete, merge, move, or reassign
 * campus data.
 */
import { seedDefaultClasses } from "./classes.server";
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

export type SchoolStructureData = {
  schoolType: string | null;
  multiCampusEnabled: boolean;
  /** True if the columns exist in the DB (migration 0030 applied). */
  columnsExist: boolean;
};

export type GetSchoolStructureResult =
  | { ok: true; data: SchoolStructureData }
  | { ok: false; error: string };

/**
 * Returns the school_type and multi_campus_enabled for the caller's school.
 */
export const getSchoolStructureServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string }) => input)
  .handler(async ({ data }): Promise<GetSchoolStructureResult> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    if (!auth.user.schoolId || auth.user.schoolId !== data.schoolId) {
      return { ok: false, error: "You do not have access to this school." };
    }

    const sb = svcClient();

    // Try selecting the new columns; if they don't exist yet (migration
    // 0030 not applied), return a graceful "not configured" response.
    const { data: school, error } = await sb
      .from("schools")
      .select("school_type, multi_campus_enabled")
      .eq("id", data.schoolId)
      .maybeSingle();

    if (error) {
      const msg = error.message;
      if (msg.includes("does not exist") || msg.includes("Could not find")) {
        return {
          ok: true,
          data: { schoolType: null, multiCampusEnabled: false, columnsExist: false },
        };
      }
      return { ok: false, error: msg };
    }

    return {
      ok: true,
      data: {
        schoolType: (school as any)?.school_type ?? null,
        multiCampusEnabled: (school as any)?.multi_campus_enabled ?? false,
        columnsExist: true,
      },
    };
  });

export type SetSchoolTypeResult =
  | { ok: true }
  | { ok: false; error: string };

/**
 * Owner-only: set the school type.
 */
export const setSchoolTypeServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string; schoolType: string }) => input)
  .handler(async ({ data }): Promise<SetSchoolTypeResult> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    if (!auth.user.schoolId || auth.user.schoolId !== data.schoolId) {
      return { ok: false, error: "You do not have access to this school." };
    }
    if (auth.user.role !== "owner") {
      return { ok: false, error: "Only the school owner can configure the school type." };
    }

    const validTypes = ["primary", "secondary", "combined"];
    if (!validTypes.includes(data.schoolType)) {
      return { ok: false, error: "Invalid school type." };
    }

    const sb = svcClient();
    const { error } = await sb
      .from("schools")
      .update({ school_type: data.schoolType })
      .eq("id", data.schoolId);

    if (error) {
      const msg = error.message;
      if (msg.includes("does not exist") || msg.includes("Could not find")) {
        return {
          ok: false,
          error:
            "This setting requires migration 0030 to be applied first. Run it in the Supabase SQL Editor.",
        };
      }
      return { ok: false, error: msg };
    }

    // Add any classes this type needs that are missing. Never removes anything.
    await seedDefaultClasses(data.schoolId);

    return { ok: true };
  });

export type SetMultiCampusResult =
  | { ok: true }
  | { ok: false; error: string };

/**
 * Owner-only: toggle the multi-campus management UI feature.
 *
 * This is a UI/UX convenience — NOT an authorization boundary. RLS policies
 * enforce campus isolation regardless of this flag. Toggling OFF does not
 * delete, merge, move, or reassign campus data.
 */
export const setMultiCampusEnabledServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string; enabled: boolean }) => input)
  .handler(async ({ data }): Promise<SetMultiCampusResult> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    if (!auth.user.schoolId || auth.user.schoolId !== data.schoolId) {
      return { ok: false, error: "You do not have access to this school." };
    }
    if (auth.user.role !== "owner") {
      return { ok: false, error: "Only the school owner can change this setting." };
    }

    const sb = svcClient();
    const { error } = await sb
      .from("schools")
      .update({ multi_campus_enabled: data.enabled })
      .eq("id", data.schoolId);

    if (error) {
      const msg = error.message;
      if (msg.includes("does not exist") || msg.includes("Could not find")) {
        return {
          ok: false,
          error:
            "This setting requires migration 0030 to be applied first. Run it in the Supabase SQL Editor.",
        };
      }
      return { ok: false, error: msg };
    }

    return { ok: true };
  });
