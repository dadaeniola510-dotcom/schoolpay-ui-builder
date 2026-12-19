/**
 * Server-side authorization guard for SchoolPay Lite server functions.
 *
 * Every privileged server function should call one of these helpers to:
 *   1. Get the authenticated user's identity
 *   2. Verify their role matches what's required
 *   3. Verify they belong to the school they're trying to act on
 *
 * This prevents ID manipulation — a user from School A cannot act on
 * School B's data even if they craft a request with School B's ID.
 */
import { createClient } from "@supabase/supabase-js";

export type AuthUser = {
  userId: string;
  email: string;
  role: string;
  schoolId: string | null;
  campusId: string | null;
};

export type AuthResult =
  | { ok: true; user: AuthUser }
  | { ok: false; error: string };

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

/**
 * Extracts the Supabase access token from the request's Authorization header
 * or `spl-auth-token` / `sb-<ref>-auth-token` cookie. Shared by requireAuth()
 * and requireVerifiedAuthUser().
 */
function extractAccessToken(request: Request): string | null {
  const authHeader = request.headers.get("authorization") ?? "";
  const cookieHeader = request.headers.get("cookie") ?? "";

  // Check Authorization header first
  if (authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7);
  }

  // Parse cookies for the access token
  if (cookieHeader) {
    const cookies = cookieHeader.split(";").map((c) => c.trim());
    for (const c of cookies) {
      // Supabase stores tokens in cookies like "sb-<ref>-auth-token=..."
      if (c.includes("-auth-token=") || c.includes("-auth-token.")) {
        const val = c.split("=").slice(1).join("=");
        // The cookie value might be URL-encoded JSON or a JWT
        try {
          const decoded = decodeURIComponent(val);
          const parsed = JSON.parse(decoded);
          if (parsed?.access_token) {
            return parsed.access_token;
          }
        } catch {
          // Might be a plain JWT
          if (val.split(".").length === 3) {
            return val;
          }
        }
      }
    }
  }

  return null;
}

/**
 * Extracts and verifies the authenticated user from a server function call.
 * The current request is available inside TanStack Start server function handlers.
 *
 * Usage:
 *   const auth = await requireAuth();
 *   if (!auth.ok) return { ok: false, error: auth.error };
 *   // auth.user.userId, auth.user.role, auth.user.schoolId
 */
export async function requireAuth(): Promise<AuthResult> {
  // In this TanStack Start version the active request is available via
  // getRequest() from "@tanstack/react-start/server" (getRequestEvent no
  // longer exists). Dynamic import avoids circular dependencies.
  let request: Request | null = null;
  try {
    const { getRequest } = await import("@tanstack/react-start/server");
    request = (getRequest() as Request | null) ?? null;
  } catch {
    return { ok: false, error: "Server context unavailable." };
  }

  if (!request) {
    return { ok: false, error: "No request context." };
  }

  const accessToken = extractAccessToken(request);
  if (!accessToken) {
    return { ok: false, error: "Authentication required." };
  }

  // Verify the token and get the user
  const sb = svcClient();
  const { data: userData, error: userError } = await sb.auth.getUser(accessToken);
  if (userError || !userData?.user) {
    return { ok: false, error: "Invalid or expired session." };
  }

  const userId = userData.user.id;
  const email = userData.user.email ?? "";
  const metaSchoolId = (userData.user.user_metadata?.["school_id"] as string) ?? null;

  // Fetch all role rows — a DB trigger may create one with school_id=null
  // before the invite-acceptance code sets the real school_id. Prefer the
  // row that has school_id set.
  // Select all columns — campus_id may not exist if migration 0010 isn't applied yet.
  const { data: roleRows, error: roleErr } = await sb
    .from("user_roles")
    .select("*")
    .eq("user_id", userId);

  if (roleErr) {
    return { ok: false, error: "Failed to fetch user role." };
  }

  // A person can hold more than one role (e.g. an owner who is also the
  // principal). Resolve deterministically: school-linked rows first, then the
  // highest-authority role. Owner rows are school-wide, so they win.
  const rank = (r: any) => ["owner", "super_admin", "admin", "principal", "finance", "teacher"].indexOf(r.role) + 1 || 99;
  const linked = (roleRows ?? []).filter((r: any) => r.school_id);
  const pool = linked.length ? linked : (roleRows ?? []);
  const roleRow = [...pool].sort((a: any, b: any) => rank(a) - rank(b))[0];

  if (!roleRow) {
    return { ok: false, error: "No role assigned to this account." };
  }

  return {
    ok: true,
    user: {
      userId,
      email,
      role: roleRow.role,
      schoolId: roleRow.school_id ?? metaSchoolId,
      campusId: (roleRow as any).campus_id ?? null,
    },
  };
}

export type VerifiedAuthUser = {
  id: string;
  email: string;
  email_confirmed_at: string | null;
  user_metadata: Record<string, unknown> | null;
};

export type VerifiedAuthResult =
  | { ok: true; user: VerifiedAuthUser }
  | { ok: false; error: string };

/**
 * Verifies the caller's Supabase Auth session and that their email has been
 * confirmed, WITHOUT requiring an existing user_roles row. Used by the parent
 * signup completion path, which runs before the parent role has been created.
 *
 * Unlike requireAuth(), this does NOT fetch user_roles — it returns only
 * trusted Auth user info (id, email, email_confirmed_at, user_metadata).
 * The access token is extracted from the same `spl-auth-token` cookie /
 * Authorization header mechanism used by requireAuth().
 */
export async function requireVerifiedAuthUser(): Promise<VerifiedAuthResult> {
  let request: Request | null = null;
  try {
    const { getRequest } = await import("@tanstack/react-start/server");
    request = (getRequest() as Request | null) ?? null;
  } catch {
    return { ok: false, error: "Server context unavailable." };
  }

  if (!request) {
    return { ok: false, error: "No request context." };
  }

  const accessToken = extractAccessToken(request);
  if (!accessToken) {
    return { ok: false, error: "Authentication required." };
  }

  const sb = svcClient();
  const { data: userData, error: userError } = await sb.auth.getUser(accessToken);
  if (userError || !userData?.user) {
    return { ok: false, error: "Invalid or expired session." };
  }

  const user = userData.user;
  if (!user.email_confirmed_at) {
    return { ok: false, error: "Email not verified." };
  }

  return {
    ok: true,
    user: {
      id: user.id,
      email: user.email ?? "",
      email_confirmed_at: user.email_confirmed_at,
      user_metadata: user.user_metadata ?? null,
    },
  };
}

/**
 * Requires the user to be a principal or owner of the specified school.
 * Prevents cross-school access by verifying school_id ownership.
 */
export async function requireSchoolAdmin(
  schoolId: string,
): Promise<AuthResult> {
  const auth = await requireAuth();
  if (!auth.ok) return auth;

  if (!auth.user.schoolId || auth.user.schoolId !== schoolId) {
    return { ok: false, error: "You do not have access to this school." };
  }

  if (!["principal", "owner"].includes(auth.user.role)) {
    return { ok: false, error: "Only principals and owners can perform this action." };
  }

  return auth;
}

/**
 * Requires the user to be a super_admin or admin.
 */
export async function requireSuperAdmin(): Promise<AuthResult> {
  const auth = await requireAuth();
  if (!auth.ok) return auth;

  if (!["super_admin", "admin"].includes(auth.user.role)) {
    return { ok: false, error: "Only platform admins can perform this action." };
  }

  return auth;
}

/**
 * Requires the user to be a teacher at the specified school.
 */
export async function requireTeacher(
  schoolId: string,
): Promise<AuthResult> {
  const auth = await requireAuth();
  if (!auth.ok) return auth;

  if (!auth.user.schoolId || auth.user.schoolId !== schoolId) {
    return { ok: false, error: "You do not have access to this school." };
  }

  if (auth.user.role !== "teacher") {
    // A principal who also teaches has a second (teacher) role row.
    if (auth.user.role === "principal" || auth.user.role === "owner") {
      const { data: tr } = await svcClient()
        .from("user_roles")
        .select("id")
        .eq("user_id", auth.user.userId)
        .eq("school_id", schoolId)
        .eq("role", "teacher")
        .limit(1);
      if ((tr?.length ?? 0) > 0) return { ok: true, user: { ...auth.user, role: "teacher" } };
    }
    return { ok: false, error: "Only teachers can perform this action." };
  }

  return auth;
}

/**
 * Checks if the teacher_subjects table exists (i.e., the migration has been run).
 * Cached after first check.
 */
let _tableExists: boolean | null = null;

export async function teacherSubjectsTableExists(): Promise<boolean> {
  if (_tableExists !== null) return _tableExists;
  const sb = svcClient();
  // Try a trivial select — if the table doesn't exist, PostgREST returns an error
  const { error } = await sb.from("teacher_subjects").select("id").limit(1);
  // Table exists only if the probe succeeds. With the service-role key RLS is
  // bypassed, so any error here means the table/column is genuinely missing.
  // Only cache a POSITIVE result — if the table doesn't exist yet, don't cache
  // false so the next call retries (the migration may have been applied since).
  if (!error) {
    _tableExists = true;
    return true;
  }
  return false;
}

/**
 * Checks if the principal_fee_access column exists on schools.
 */
let _feeAccessColExists: boolean | null = null;

export async function principalFeeAccessColExists(): Promise<boolean> {
  if (_feeAccessColExists !== null) return _feeAccessColExists;
  const sb = svcClient();
  const { error } = await sb.from("schools").select("principal_fee_access").limit(1);
  // Column exists only if the probe succeeds with no error.
  _feeAccessColExists = !error;
  return _feeAccessColExists;
}

/**
 * Resolves the effective role for authorization. requireAuth() returns the
 * RAW database role string ("finance", "principal", "owner", …). Finance staff
 * are stored as "finance" in the DB but normalised to "finance_staff" in the
 * browser session — server-side guards match the raw value.
 */
function rawRole(role: string): string {
  return role === "finance_staff" ? "finance" : role;
}

/**
 * Requires the caller to be authorised to manage school fees.
 *
 *   - Financial staff ("finance") and owners ("owner") always pass.
 *   - Principals ("principal") pass ONLY when the school owner has turned on
 *     `principal_fee_access` (default OFF). If the column does not exist yet
 *     (migration 0002 not applied), principals are denied — safe default.
 *
 * This is enforced on the server, so a principal cannot bypass it by calling
 * the API directly or opening a hidden URL.
 */
export async function requireFeeManager(
  schoolId: string,
): Promise<AuthResult> {
  const auth = await requireAuth();
  if (!auth.ok) return auth;

  if (!auth.user.schoolId || auth.user.schoolId !== schoolId) {
    return { ok: false, error: "You do not have access to this school." };
  }

  const role = rawRole(auth.user.role);

  // Financial staff and owners always manage fees.
  if (role === "finance" || role === "owner") return auth;

  // Principals only when the owner has explicitly enabled it.
  if (role === "principal") {
    const sb = svcClient();
    const { data, error } = await sb
      .from("schools")
      .select("principal_fee_access")
      .eq("id", schoolId)
      .maybeSingle();
    if (error || !data?.principal_fee_access) {
      return {
        ok: false,
        error:
          "Fee management is restricted to Financial Staff. The school owner can enable principal access in Owner Settings.",
      };
    }
    return auth;
  }

  return { ok: false, error: "You are not authorised to manage school fees." };
}
