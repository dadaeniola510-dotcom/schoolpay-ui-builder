import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * Legacy /admin/staff route — redirects to the Super Admin dashboard's
 * Manage Staff section, which now has a working "Create Admin" dialog.
 */
export const Route = createFileRoute("/admin/staff")({
  beforeLoad: () => {
    throw redirect({ to: "/dashboard/super-admin" });
  },
  component: () => null,
});
