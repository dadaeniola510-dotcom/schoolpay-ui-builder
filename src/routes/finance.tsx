import { createFileRoute, Outlet } from "@tanstack/react-router";
import { UserRoundPlus, FileBarChart, Settings, ListChecks, ShieldQuestion, MessageSquare, Wallet } from "lucide-react";

import { DashboardShell, type NavItem } from "@/components/dashboard/DashboardShell";
import { RoleGuard } from "@/components/dashboard/RoleGuard";
import { LogoutButton } from "@/components/dashboard/LogoutButton";
import { VerifiedBadge } from "@/components/brand/VerifiedBadge";
import { Toaster } from "@/components/ui/sonner";
import { useApp } from "@/lib/app-state";
import { useAuth } from "@/lib/auth-context";

const nav: NavItem[] = [
  { label: "Record Payment", to: "/finance", icon: UserRoundPlus },
  { label: "Payment Approvals", to: "/finance/approvals", icon: ListChecks },
  { label: "Fee Credits", to: "/finance/credits", icon: Wallet },
  { label: "Fee Structures", to: "/finance/fee-structures", icon: ShieldQuestion },
  { label: "Fee Overrides", to: "/finance/fee-overrides", icon: FileBarChart },
  { label: "Payment Reports", to: "/finance/reports", icon: Settings },
  { label: "School Costs", to: "/finance/licence-fees", icon: Wallet },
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
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <VerifiedBadge size={26} tone="gold" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-navy-foreground">{session?.name ?? "Finance Staff"}</p>
                <p className="truncate text-xs text-navy-foreground/65">{school?.name ?? "School"}</p>
              </div>
            </div>
            <LogoutButton
              redirectPath="/login"
              className="text-navy-foreground/70 hover:bg-sidebar-accent/60 hover:text-navy-foreground"
            />
          </div>
        }
      >
        <Outlet />
        <Toaster />
      </DashboardShell>
    </RoleGuard>
  );
}
