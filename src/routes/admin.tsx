import { createFileRoute, Outlet } from "@tanstack/react-router";
import {
  LayoutDashboard,
  ClipboardCheck,
  Building2,
  Wallet,
  ScrollText,
  Library,
  FileQuestion,
  Users,
  Flag,
} from "lucide-react";

import { DashboardShell, type NavItem } from "@/components/dashboard/DashboardShell";
import { RoleGuard } from "@/components/dashboard/RoleGuard";
import { useAuth } from "@/lib/auth-context";
import { Toaster } from "@/components/ui/sonner";

export const Route = createFileRoute("/admin")({
  component: AdminLayout,
});

const nav: NavItem[] = [
  { label: "Dashboard", to: "/admin", icon: LayoutDashboard },
  { label: "Approvals", to: "/admin/approvals", icon: ClipboardCheck },
  { label: "Schools", to: "/admin/schools", icon: Building2 },
  { label: "Subscriptions", to: "/admin/subscriptions", icon: Wallet },
  { label: "Payment Settings", to: "/admin/payment-settings", icon: Wallet },
  { label: "Flagged Reversals", to: "/admin/reversals", icon: Flag },
  { label: "Audit Log", to: "/admin/audit", icon: ScrollText },
  { label: "Shared Library", to: "/admin/library", icon: Library },
  { label: "Past Questions", to: "/admin/past-questions", icon: FileQuestion },
  { label: "Manage Staff", to: "/admin/staff", icon: Users, locked: true },
];

function AdminLayout() {
  const { session } = useAuth();
  const name = session?.name ?? "Platform Admin";
  const initials = name.split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase();
  return (
    <RoleGuard allowed={["admin", "super_admin"]} loginPath="/staff-login">
      <DashboardShell
        roleLabel="Platform Admin"
        nav={nav}
        footer={
          <div className="flex items-center gap-2.5">
            <div className="flex size-8 items-center justify-center rounded-full bg-gold-soft text-xs font-semibold text-gold-foreground">
              {initials}
            </div>
            <div className="leading-tight">
              <div className="text-sm font-medium">{name}</div>
              <div className="text-[11px] text-navy-foreground/60">
                {session?.role === "super_admin" ? "Super Admin" : "Platform Admin"}
              </div>
            </div>
          </div>
        }
      >
        <Outlet />
        <Toaster />
      </DashboardShell>
    </RoleGuard>
  );
}
