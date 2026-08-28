import { createFileRoute, Outlet } from "@tanstack/react-router";
import {
  LayoutDashboard,
  Users,
  Wallet,
  ListChecks,
  ShieldQuestion,
  BellRing,
  Globe,
  FileSpreadsheet,
  Flag,
  CalendarDays,
  GraduationCap,
  ClipboardList,
  Settings,
} from "lucide-react";

import { DashboardShell, type NavItem } from "@/components/dashboard/DashboardShell";
import { VerifiedBadge } from "@/components/brand/VerifiedBadge";
import { Toaster } from "@/components/ui/sonner";
import { SCHOOL } from "@/lib/mock/principal";

export const Route = createFileRoute("/principal")({
  component: PrincipalLayout,
});

const nav: NavItem[] = [
  { label: "Overview", to: "/principal", icon: LayoutDashboard },
  { label: "Teachers", to: "/principal/teachers", icon: Users },
  { label: "Finance Staff", to: "/principal/finance-staff", icon: Wallet },
  { label: "Fee Structures", to: "/principal/fee-structures", icon: ListChecks },
  { label: "Fee Overrides", to: "/principal/fee-overrides", icon: ShieldQuestion },
  { label: "Reminder Settings", to: "/principal/reminders", icon: BellRing },
  { label: "Custom Domain", to: "/principal/custom-domain", icon: Globe, locked: true },
  { label: "Report Card Settings", to: "/principal/report-card-settings", icon: FileSpreadsheet },
  { label: "House System", to: "/principal/house-system", icon: Flag },
  { label: "School Calendar", to: "/principal/calendar", icon: CalendarDays },
  { label: "Pupils & Payments", to: "/principal/pupils", icon: GraduationCap },
  { label: "Report Cards", to: "/principal/report-cards", icon: ClipboardList },
  { label: "Account Settings", to: "/principal/settings", icon: Settings },
];

function PrincipalLayout() {
  return (
    <DashboardShell
      roleLabel="Principal"
      nav={nav}
      footer={
        <div className="flex items-center gap-2.5">
          <VerifiedBadge size={30} tone="gold" />
          <div className="leading-tight">
            <div className="text-sm font-medium">{SCHOOL.principal}</div>
            <div className="text-[11px] text-navy-foreground/60">{SCHOOL.name}</div>
          </div>
        </div>
      }
    >
      <Outlet />
      <Toaster />
    </DashboardShell>
  );
}
