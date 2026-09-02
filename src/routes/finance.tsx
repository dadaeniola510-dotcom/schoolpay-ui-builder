import { createFileRoute, Outlet } from "@tanstack/react-router";
import { UserRoundPlus, FileBarChart, Settings, ListChecks, ShieldQuestion, MessageSquare, BellRing } from "lucide-react";

import { DashboardShell, type NavItem } from "@/components/dashboard/DashboardShell";
import { RoleGuard } from "@/components/dashboard/RoleGuard";
import { VerifiedBadge } from "@/components/brand/VerifiedBadge";
import { Toaster } from "@/components/ui/sonner";
import { useApp } from "@/lib/app-state";
import { useAuth } from "@/lib/auth-context";

const nav: NavItem[] = [
  { label: "Record Payment", to: "/finance", icon: UserRoundPlus },
  { label: "Fee Structures", to: "/finance/fee-structures", icon: ListChecks },
  { label: "Fee Overrides", to: "/finance/fee-overrides", icon: ShieldQuestion },
  { label: "Payment Reports", to: "/finance/reports", icon: FileBarChart },
  { label: "Reminder Settings", to: "/finance/communication-settings", icon: BellRing },
  { label: "Communication Settings", to: "/finance/communication-settings", icon: MessageSquare },
  { label: "Account Settings", to: "/finance/settings", icon: Settings },
];

export const Route = createFileRoute("/finance")({
  component: FinanceLayout,
});

function FinanceLayout() {
  const { session, currentSchool } = useApp();
  const school = currentSchool();
  return (
    <RoleGuard allowed={["finance_staff"]} loginPath="/login">
      <DashboardShell
        roleLabel="Finance Staff"
        nav={nav}
        footer={
          <div className="flex items-center gap-2.5">
            <VerifiedBadge size={26} tone="gold" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-navy-foreground">{session?.name ?? "Finance Staff"}</p>
              <p className="truncate text-xs text-navy-foreground/65">{school?.name ?? "School"}</p>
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
