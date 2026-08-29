import { createFileRoute, Outlet } from "@tanstack/react-router";
import { LayoutDashboard, Users, FileBarChart } from "lucide-react";

import { DashboardShell, type NavItem } from "@/components/dashboard/DashboardShell";
import { VerifiedBadge } from "@/components/brand/VerifiedBadge";
import { Toaster } from "@/components/ui/sonner";
import { OWNER } from "@/lib/mock/owner";

const nav: NavItem[] = [
  { label: "Overview", to: "/dashboard/owner", icon: LayoutDashboard },
  { label: "Staff", to: "/dashboard/owner/staff", icon: Users },
  { label: "Reports", to: "/dashboard/owner/reports", icon: FileBarChart },
];

export const Route = createFileRoute("/dashboard/owner")({
  component: OwnerLayout,
});

function OwnerLayout() {
  return (
    <DashboardShell
      roleLabel="School Owner"
      nav={nav}
      footer={
        <div className="flex items-center gap-2.5">
          <VerifiedBadge size={26} tone="gold" />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-navy-foreground">{OWNER.name}</p>
            <p className="truncate text-xs text-navy-foreground/65">{OWNER.school}</p>
          </div>
        </div>
      }
    >
      <Outlet />
      <Toaster />
    </DashboardShell>
  );
}
