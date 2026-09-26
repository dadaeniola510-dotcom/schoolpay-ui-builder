/**
 * Real Supabase-backed auth context.
 *
 * Replaces the in-memory session from AppStateProvider for authentication:
 *   - Restores session from Supabase on mount (survives page reloads / SSR)
 *   - Resolves role via the `user_roles` table + profile via `profiles`
 *   - Provides signIn / signInStaff / signOut / signUpParent backed by Supabase Auth
 *
 * The rest of AppStateProvider (data CRUD) still runs on in-memory mock data
 * and will be migrated incrementally. Components that need the real session
 * should use `useAuth()`; the `RoleGuard` has been updated to use this.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import { getSupabase, isSupabaseConfigured } from "./supabase";
import { completePrincipalInviteServer } from "./invite.server";
import { completeParentSignupServer } from "./student.server";
import { completeStaffInviteServer } from "./staff-invitation.server";
import { isStudentId, syntheticEmailFor } from "./student-utils";
import type { Role } from "./app-state";

export type AuthSession = {
  role: Role;
  name: string;
  email: string;
  schoolId: string | null;
  campusId: string | null;
  userId: string;
} | null;

type AuthResult =
  | { ok: true; role: Role }
  | { ok: false; error: string; needsVerification?: boolean };

type AuthContextValue = {
  session: AuthSession;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signInStaff: (email: string, password: string) => Promise<AuthResult>;
  signUpParent: (
    name: string,
    email: string,
    password: string,
  ) => Promise<{ ok: true; needsVerification: boolean } | { ok: false; error: string }>;
  resendVerification: (email: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  refreshSession: () => Promise<void>;
  signUpWithInvite: (
    name: string,
    email: string,
    password: string,
    inviteCode: string,
  ) => Promise<{ ok: true; needsVerification: boolean; role?: Role } | { ok: false; error: string }>;
  completeInviteWithSession: (password: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AuthContextValue | null>(null);

/**
 * Module-level session cache. Survives across route navigations within the
 * same SPA session so we don't re-fetch user_roles + profiles (~600ms of
 * Supabase round-trips) on every page mount. Cleared on sign-out or when
 * the auth user changes.
 */
let cachedSession: AuthSession = null;
let cachedUserId: string | null = null;

/** Staff-only roles for platform admin sign-in. */
const STAFF_ROLES: Role[] = ["admin", "super_admin"];

/** Maps a Supabase role string to our internal Role type. */
function normalizeRole(r: string | null | undefined): Role {
  if (!r) return "parent";
  // DB uses "finance" for finance_staff
  if (r === "finance") return "finance_staff";
  return r as Role;
}

async function resolveSession(
  userId: string,
  email: string,
  userMeta?: Record<string, unknown> | null,
): Promise<AuthSession> {
  const sb = getSupabase();
  if (!sb) return null;

  // Fetch ALL role rows + profile in parallel. A DB trigger may create a
  // user_roles row with school_id=null before the invite-acceptance code
  // inserts/updates one with the real school_id. We must prefer the row
  // that has school_id set, not just take the first one (.limit(1) was
  // non-deterministic and sometimes picked the null row).
  const [roleRes, profileRes] = await Promise.all([
    sb.from("user_roles").select("*").eq("user_id", userId),
    sb.from("profiles").select("full_name,school_id").eq("id", userId).limit(1),
  ]);

  const roleRows = roleRes.data ?? [];
  // Prefer a row with a non-null school_id; fall back to the first row.
  const roleRow: any = roleRows.find((r: any) => r.school_id) ?? roleRows[0];
  const profileRow = profileRes.data?.[0];

  // Final fallback: user_metadata.school_id (set during invite). The DB
  // trigger may have created a user_roles row with school_id=null and the
  // invite-acceptance UPDATE/INSERT may not have run yet (or failed).
  const metaSchoolId = (userMeta?.["school_id"] as string) ?? null;

  return {
    role: normalizeRole(roleRow?.role),
    name: profileRow?.full_name ?? email,
    email,
    schoolId: roleRow?.school_id ?? profileRow?.school_id ?? metaSchoolId ?? null,
    campusId: roleRow?.campus_id ?? null,
    userId,
  };
}

/**
 * Cached wrapper around resolveSession. Returns the cached session if the
 * user hasn't changed, avoiding 2 Supabase queries (~600ms) on every page
 * navigation. The cache is module-level (survives route changes) and cleared
 * on sign-out or when the auth user changes.
 */
async function resolveSessionCached(
  userId: string,
  email: string,
  userMeta?: Record<string, unknown> | null,
): Promise<AuthSession> {
  if (cachedSession && cachedUserId === userId) {
    return cachedSession;
  }
  const resolved = await resolveSession(userId, email, userMeta);
  cachedSession = resolved;
  cachedUserId = userId;
  return resolved;
}

/**
 * Mirrors the Supabase access token into a cookie so server functions
 * (same-origin POSTs) can authenticate the caller. supabase-js stores the
 * session in localStorage, which the server cannot read.
 */
function syncAuthCookie(token: string | null | undefined) {
  if (typeof document === "undefined") return;
  if (token) {
    document.cookie = `spl-auth-token=${token}; path=/; SameSite=Lax; max-age=3600`;
  } else {
    document.cookie = "spl-auth-token=; path=/; SameSite=Lax; max-age=0";
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession>(null);
  const [loading, setLoading] = useState(true);

  // Restore session on mount + listen for auth changes
  useEffect(() => {
    const sb = getSupabase();
    if (!sb) {
      setLoading(false);
      return;
    }

    let cancelled = false;

    // Restore existing session
    sb.auth.getSession().then(async ({ data }) => {
      if (cancelled) return;
      syncAuthCookie(data.session?.access_token);
      const user = data.session?.user;
      if (user) {
        const resolved = await resolveSessionCached(user.id, user.email ?? "", user.user_metadata);
        if (!cancelled) setSession(resolved);
      } else {
        cachedSession = null;
        cachedUserId = null;
      }
      if (!cancelled) setLoading(false);
    }).catch(() => {
      if (!cancelled) setLoading(false);
    });

    // Listen for future changes (sign-in / sign-out / token refresh).
    // Skip INITIAL_SESSION — already handled by getSession() above, so
    // resolving it again would fire duplicate user_roles/profiles queries.
    const { data: listener } = sb.auth.onAuthStateChange(async (event, sbSession) => {
      if (event === "INITIAL_SESSION") return;
      syncAuthCookie(sbSession?.access_token);
      const user = sbSession?.user;
      if (!user) {
        cachedSession = null;
        cachedUserId = null;
        setSession(null);
        return;
      }
      // Skip re-resolving if the user matches the cache (e.g. TOKEN_REFRESHED,
      // SIGNED_IN after signIn callback already resolved). Only re-resolve
      // when the user changed or the cache was cleared.
      if (cachedSession && cachedUserId === user.id) return;
      const resolved = await resolveSessionCached(user.id, user.email ?? "", user.user_metadata);
      if (!cancelled) setSession(resolved);
    });

    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Authentication is not configured." };

    // If the identifier looks like a Student ID (SPL/YY/NNNN), convert it
    // to the synthetic email before calling Supabase auth.
    let authEmail = email.trim();
    if (isStudentId(authEmail)) {
      authEmail = syntheticEmailFor(authEmail);
    }

    const { data, error } = await sb.auth.signInWithPassword({ email: authEmail, password });
    if (error) {
      const msg = (error.message ?? "").toLowerCase();
      if (msg.includes("email not confirmed") || msg.includes("email_not_confirmed")) {
        return { ok: false, error: "Please verify your email address before continuing.", needsVerification: true };
      }
      return { ok: false, error: error.message };
    }

    const user = data.user;
    if (!user) return { ok: false, error: "Sign-in failed." };

    const resolved = await resolveSessionCached(user.id, user.email ?? email, user.user_metadata);
    setSession(resolved);
    if (!resolved) return { ok: false, error: "Could not resolve your account." };
    return { ok: true, role: resolved.role };
  }, []);

  const signInStaff = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Authentication is not configured." };

    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) return { ok: false, error: error.message };

    const user = data.user;
    if (!user) return { ok: false, error: "Sign-in failed." };

    const resolved = await resolveSessionCached(user.id, user.email ?? email, user.user_metadata);
    setSession(resolved);
    if (!resolved) return { ok: false, error: "Could not resolve your account." };
    if (!STAFF_ROLES.includes(resolved.role))
      return { ok: false, error: "This sign-in is for platform staff only." };
    return { ok: true, role: resolved.role };
  }, []);

  const signUpParent = useCallback(
    async (name: string, email: string, password: string): Promise<{ ok: true; needsVerification: boolean } | { ok: false; error: string }> => {
      const sb = getSupabase();
      if (!sb) return { ok: false, error: "Authentication is not configured." };

      // Use Supabase Auth's native signUp — when email confirmation is
      // enabled in the project settings, this creates an unconfirmed user
      // and sends a verification OTP email.  No custom OTP system.
      const { data, error } = await sb.auth.signUp({
        email,
        password,
        options: { data: { full_name: name, role: "parent" } },
      });
      if (error) {
        const msg = (error.message ?? "").toLowerCase();
        if (msg.includes("already") || msg.includes("registered"))
          return { ok: false, error: "An account with this email already exists. Try signing in instead." };
        return { ok: false, error: error.message };
      }

      // Email confirmation enabled → no session returned; user must verify OTP.
      if (!data.session) {
        return { ok: true, needsVerification: true };
      }

      // Email confirmation disabled → auto-confirmed; complete profile + roles.
      // Sync the session token to the cookie so the server function can auth us.
      syncAuthCookie(data.session?.access_token);
      const result = await completeParentSignupServer({
        data: { name },
      });
      if (!result.ok) return { ok: false, error: result.error };
      const resolved = await resolveSessionCached(data.user!.id, email);
      setSession(resolved);
      return { ok: true, needsVerification: false };
    },
    [],
  );

  const signUpWithInvite = useCallback(
    async (
      name: string,
      email: string,
      password: string,
      inviteCode: string,
    ): Promise<{ ok: true; needsVerification: boolean; role?: Role } | { ok: false; error: string }> => {
      const sb = getSupabase();
      if (!sb) return { ok: false, error: "Authentication is not configured." };

      // Use Supabase Auth's native signUp — when email confirmation is
      // enabled, this creates an unconfirmed user and sends a verification
      // OTP email.  The role/school/campus are NOT set here — they come from
      // the invitation record on the server after OTP verification.
      const { data, error } = await sb.auth.signUp({
        email,
        password,
        options: { data: { full_name: name, invite_code: inviteCode } },
      });
      if (error) {
        const msg = (error.message ?? "").toLowerCase();
        if (msg.includes("already") || msg.includes("registered"))
          return { ok: false, error: "An account with this email already exists. Try signing in instead." };
        return { ok: false, error: error.message };
      }

      // Email confirmation enabled → no session returned; user must verify OTP.
      if (!data.session) {
        return { ok: true, needsVerification: true };
      }

      // Email confirmation disabled → auto-confirmed; complete invitation.
      syncAuthCookie(data.session?.access_token);
      const result = await completeStaffInviteServer({
        data: { inviteCode },
      });
      if (!result.ok) return { ok: false, error: result.error };

      const resolved = await resolveSessionCached(data.user!.id, email);
      setSession(resolved);
      return { ok: true, needsVerification: false, role: result.role as Role };
    },
    [],
  );

  const completeInviteWithSession = useCallback(
    async (password: string): Promise<AuthResult> => {
      const sb = getSupabase();
      if (!sb) return { ok: false, error: "Authentication is not configured." };

      const { data: userData } = await sb.auth.getUser();
      const user = userData.user;
      if (!user)
        return { ok: false, error: "No active session. Please use the link from your invite email." };

      const meta = user.user_metadata ?? {};
      const role: Role = meta["role"] === "principal" ? "principal" : "parent";
      const schoolId: string | null = meta["school_id"] ?? null;
      const name: string = meta["full_name"] ?? user.email ?? "";

      // Use server function: sets password + writes user_roles/profiles
      // with service role key (bypasses RLS). This ensures the principal
      // shows up on the owner dashboard immediately after acceptance.
      const result = await completePrincipalInviteServer({
        data: {
          userId: user.id,
          password,
          name,
          email: user.email ?? "",
          schoolId: schoolId ?? "",
        },
      });
      if (!result.ok) return { ok: false, error: result.error };

      const resolved = await resolveSessionCached(user.id, user.email ?? "", user.user_metadata);
      if (resolved && (!resolved.role || resolved.role === "parent") && role !== "parent") {
        const fallback = { ...resolved, role, schoolId: schoolId ?? resolved.schoolId };
        setSession(fallback);
        return { ok: true, role };
      }
      setSession(resolved);
      if (!resolved) return { ok: false, error: "Could not resolve your account." };
      return { ok: true, role: resolved.role };
    },
    [],
  );

  const resendVerification = useCallback(
    async (email: string): Promise<{ ok: true } | { ok: false; error: string }> => {
      const sb = getSupabase();
      if (!sb) return { ok: false, error: "Authentication is not configured." };
      let authEmail = email.trim();
      if (isStudentId(authEmail)) {
        authEmail = syntheticEmailFor(authEmail);
      }
      const { error } = await sb.auth.resend({ type: "signup", email: authEmail });
      if (error) {
        const msg = (error.message ?? "").toLowerCase();
        if (msg.includes("rate limit") || msg.includes("too many"))
          return { ok: false, error: "Too many requests. Please wait a moment and try again." };
        return { ok: false, error: "Could not resend the verification code. Please try again later." };
      }
      return { ok: true };
    },
    [],
  );

  const refreshSession = useCallback(async () => {
    const sb = getSupabase();
    if (!sb) return;
    const { data } = await sb.auth.getSession();
    const user = data.session?.user;
    if (!user) return;
    cachedSession = null;
    cachedUserId = null;
    const resolved = await resolveSessionCached(user.id, user.email ?? "", user.user_metadata);
    setSession(resolved);
  }, []);

  const signOut = useCallback(async () => {
    const sb = getSupabase();
    if (sb) await sb.auth.signOut();
    cachedSession = null;
    cachedUserId = null;
    setSession(null);
  }, []);

  return (
    <Ctx.Provider value={{ session, loading, signIn, signInStaff, signUpParent, signUpWithInvite, completeInviteWithSession, resendVerification, refreshSession, signOut }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

export { isSupabaseConfigured };
