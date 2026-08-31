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
import type { Role } from "./app-state";

export type AuthSession = {
  role: Role;
  name: string;
  email: string;
  schoolId: string | null;
  userId: string;
} | null;

type AuthResult =
  | { ok: true; role: Role }
  | { ok: false; error: string };

type AuthContextValue = {
  session: AuthSession;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signInStaff: (email: string, password: string) => Promise<AuthResult>;
  signUpParent: (
    name: string,
    email: string,
    password: string,
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  signUpWithInvite: (
    name: string,
    email: string,
    password: string,
    role: Role,
    schoolId: string | null,
  ) => Promise<AuthResult>;
  completeInviteWithSession: (password: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AuthContextValue | null>(null);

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
): Promise<AuthSession> {
  const sb = getSupabase();
  if (!sb) return null;

  // Fetch role from user_roles + profile from profiles in parallel
  const [roleRes, profileRes] = await Promise.all([
    sb.from("user_roles").select("role,school_id").eq("user_id", userId).limit(1),
    sb.from("profiles").select("full_name,school_id").eq("id", userId).limit(1),
  ]);

  const roleRow = roleRes.data?.[0];
  const profileRow = profileRes.data?.[0];

  return {
    role: normalizeRole(roleRow?.role),
    name: profileRow?.full_name ?? email,
    email,
    schoolId: roleRow?.school_id ?? profileRow?.school_id ?? null,
    userId,
  };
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
      const user = data.session?.user;
      if (user) {
        const resolved = await resolveSession(user.id, user.email ?? "");
        if (!cancelled) setSession(resolved);
      }
      if (!cancelled) setLoading(false);
    });

    // Listen for future changes (sign-in / sign-out)
    const { data: listener } = sb.auth.onAuthStateChange(async (_event, sbSession) => {
      const user = sbSession?.user;
      if (!user) {
        setSession(null);
        return;
      }
      const resolved = await resolveSession(user.id, user.email ?? "");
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

    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) return { ok: false, error: error.message };

    const user = data.user;
    if (!user) return { ok: false, error: "Sign-in failed." };

    const resolved = await resolveSession(user.id, user.email ?? email);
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

    const resolved = await resolveSession(user.id, user.email ?? email);
    setSession(resolved);
    if (!resolved) return { ok: false, error: "Could not resolve your account." };
    if (!STAFF_ROLES.includes(resolved.role))
      return { ok: false, error: "This sign-in is for platform staff only." };
    return { ok: true, role: resolved.role };
  }, []);

  const signUpParent = useCallback(
    async (name: string, email: string, password: string): Promise<{ ok: true } | { ok: false; error: string }> => {
      const sb = getSupabase();
      if (!sb) return { ok: false, error: "Authentication is not configured." };

      const { data, error } = await sb.auth.signUp({
        email,
        password,
        options: { data: { full_name: name } },
      });
      if (error) return { ok: false, error: error.message };

      const user = data.user;
      if (!user) return { ok: false, error: "Sign-up failed." };

      const resolved = await resolveSession(user.id, user.email ?? email);
      setSession(resolved);
      return { ok: true };
    },
    [],
  );

  const signUpWithInvite = useCallback(
    async (
      name: string,
      email: string,
      password: string,
      role: Role,
      schoolId: string | null,
    ): Promise<AuthResult> => {
      const sb = getSupabase();
      if (!sb) return { ok: false, error: "Authentication is not configured." };

      const { data, error } = await sb.auth.signUp({
        email,
        password,
        options: { data: { full_name: name } },
      });
      if (error) {
        if (
          error.message.includes("already been registered") ||
          error.message.includes("already exists") ||
          error.message.includes("User already registered")
        ) {
          return {
            ok: false,
            error:
              "An account with this email already exists. If you received an invite email, click the link in it to set your password.",
          };
        }
        return { ok: false, error: error.message };
      }

      const user = data.user;
      if (!user) return { ok: false, error: "Sign-up failed." };

      // Try to create a user_roles row. This may fail due to RLS —
      // a database trigger should handle this in production. If it fails,
      // we fall back to the role passed from the invite.
      const dbRole = role === "finance_staff" ? "finance" : role;
      await sb.from("user_roles").insert({ user_id: user.id, role: dbRole, school_id: schoolId });

      const resolved = await resolveSession(user.id, user.email ?? email);
      // If resolveSession couldn't find a role row (insert was blocked by RLS),
      // use the role from the invite so the user reaches the right dashboard.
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

      // Set the user's password
      const { error: updateError } = await sb.auth.updateUser({
        password,
        data: { full_name: name },
      });
      if (updateError) return { ok: false, error: updateError.message };

      // Insert user_roles row (service-role not available here, so RLS may block)
      const dbRole = role === "finance_staff" ? "finance" : role;
      await sb.from("user_roles").insert({ user_id: user.id, role: dbRole, school_id: schoolId });

      // Update profile with name + school_id
      await sb.from("profiles").update({ full_name: name, school_id: schoolId }).eq("id", user.id);

      const resolved = await resolveSession(user.id, user.email ?? "");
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

  const signOut = useCallback(async () => {
    const sb = getSupabase();
    if (sb) await sb.auth.signOut();
    setSession(null);
  }, []);

  return (
    <Ctx.Provider value={{ session, loading, signIn, signInStaff, signUpParent, signUpWithInvite, completeInviteWithSession, signOut }}>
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
