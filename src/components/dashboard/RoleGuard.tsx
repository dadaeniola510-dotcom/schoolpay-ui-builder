import { Navigate, Outlet } from "@tanstack/react-router";

import { useApp, type Role } from "@/lib/app-state";

/**
 * Client-side role guard for dashboard layout routes. If there is no session,
 * or the session's role isn't in `allowed`, redirect to the appropriate login
 * page. There is no persistence in this pass, so a fresh SSR load of a dashboard
 * always redirects to login — the user reaches a dashboard by authenticating
 * first (register / accept-invite / login), which sets the in-memory session.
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
  const { session } = useApp();
  const ok = session && allowed.includes(session.role);

  if (!ok) {
    // Preserve where they were heading so login can return them there.
    return <Navigate to={loginPath} />;
  }
  return <>{children ?? <Outlet />}</>;
}
