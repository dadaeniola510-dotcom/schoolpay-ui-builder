import { createFileRoute, Outlet } from "@tanstack/react-router";
import { UserRoundPlus, FileBarChart, Settings } from "lucide-react";

import { DashboardShell, type NavItem } from "@/components/dashboard/DashboardShell";
import { VerifiedBadge } from "@/components/brand/VerifiedBadge";
import { Toaster } from "@/components/ui/sonner";
import { BURSAR } from "@/lib/mock/finance";

const nav: NavItem[] = [
  { label: "Record Payment", to: "/finance", icon: UserRoundPlus },
  { label: "Payment Reports", to: "/finance/reports", icon: FileBarChart },
  { label: "Account Settings", to: "/finance/settings", icon: Settings },
];

export const Route = createFileRoute("/finance")({
  component: FinanceLayout,
});

function FinanceLayout() {
  return (
    <DashboardShell
      roleLabel="Finance Staff"
      nav={nav}
      footer={
        <div className="flex items-center gap-2.5">
          <VerifiedBadge size={26} tone="gold" />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-navy-foreground">{BURSAR.name}</p>
            <p className="truncate text-xs text-navy-foreground/65">{BURSAR.school}</p>
          </div>
        </div>
      }
    >
      <Outlet />
      <Toaster />
    </DashboardShell>
  );
}
