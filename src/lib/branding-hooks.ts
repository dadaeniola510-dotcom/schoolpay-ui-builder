/**
 * Client hook for white-label school branding.
 *
 * Resolves the authenticated user's school + its branding settings (one fetch,
 * cached for the session) and returns the merged SchoolBranding. Branding is
 * always for the caller's OWN school — the settings table is public-read
 * (branding is public identity), and the schools row is RLS-scoped to the
 * user's own school, so cross-school leakage is impossible.
 */
import { useCallback, useEffect, useState } from "react";

import { getSupabase } from "./supabase";
import { useAuth } from "./auth-context";
import { resolveSchoolBranding, type SchoolBranding } from "./branding";

type State = {
  branding: SchoolBranding | null;
  loading: boolean;
};

// Module cache: branding rarely changes and avoids a refetch on every route
// navigation. Keyed by schoolId; cleared on sign-out.
let cache: { schoolId: string; branding: SchoolBranding } | null = null;

export function useSchoolBranding(): State {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const [state, setState] = useState<State>(() => {
    if (cache && cache.schoolId === schoolId) {
      return { branding: cache.branding, loading: false };
    }
    return { branding: null, loading: !schoolId ? false : true };
  });

  const fetchBranding = useCallback(async (sid: string) => {
    const sb = getSupabase();
    if (!sb) return null;
    const [schoolRes, settingsRes] = await Promise.all([
      sb.from("schools").select("id, name, logo_url, plan").eq("id", sid).maybeSingle(),
      sb.from("school_homepage_settings").select("*").eq("school_id", sid).maybeSingle(),
    ]);
    if (schoolRes.error || !schoolRes.data) return null;
    return resolveSchoolBranding(
      schoolRes.data as { id: string; name: string; logo_url: string | null; plan: string | null },
      // The settings row includes the 0024 branding columns; cast through
      // unknown since supabase-js returns a loose record.
      (settingsRes.data as unknown as Parameters<typeof resolveSchoolBranding>[1]) ?? null,
    );
  }, []);

  useEffect(() => {
    if (!schoolId) {
      setState({ branding: null, loading: false });
      return;
    }
    if (cache && cache.schoolId === schoolId) {
      setState({ branding: cache.branding, loading: false });
      return;
    }
    let cancelled = false;
    setState({ branding: null, loading: true });
    fetchBranding(schoolId).then((b) => {
      if (cancelled) return;
      if (b) cache = { schoolId, branding: b };
      setState({ branding: b, loading: false });
    });
    return () => {
      cancelled = true;
    };
  }, [schoolId, fetchBranding]);

  return state;
}

/** Clear the branding cache (called on sign-out). */
export function clearBrandingCache() {
  cache = null;
}
