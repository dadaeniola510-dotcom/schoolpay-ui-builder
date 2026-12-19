import { Navigate, Outlet } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";

import { useAuth } from "@/lib/auth-context";
import type { Role } from "@/lib/app-state";

/**
 * Client-side role guard for dashboard layout routes.
 *
 * Uses the real Supabase-backed auth context (useAuth) so sessions survive
 * page reloads and SSR. While the session is being restored from Supabase,
 * a loading spinner is shown instead of redirecting to login.
 */
export function RoleGuard({
  allowed,
  loginPath = "/login",
  children,
}: {
  allowed: Role[];
  /** Where to send unauthenticated users. Admin/Super Admin use /staff-login. */
  loginPath?: string;
  children?: React.ReactNode;
}) {
  const { session, loading } = useAuth();

  // Show a spinner while restoring the session from Supabase
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const ok =
    session &&
    (allowed.includes(session.role) || (session.alsoPrincipal === true && allowed.includes("principal")) ||
      (session.alsoTeacher === true && allowed.includes("teacher")));
  if (!ok) {
    return <Navigate to={loginPath} />;
  }
  return <>{children ?? <Outlet />}</>;
}
