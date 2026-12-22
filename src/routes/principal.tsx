import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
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
  ClipboardCheck,
  ClipboardList,
  Settings,
  Palette,
  BookOpen,
  MessageSquare,
  MessageCircle,
  School,
  Sparkles,
  ArrowLeftRight,
} from "lucide-react";

import { DashboardShell, type NavItem } from "@/components/dashboard/DashboardShell";
import { RoleGuard } from "@/components/dashboard/RoleGuard";
import { VerifiedBadge } from "@/components/brand/VerifiedBadge";
import { Toaster } from "@/components/ui/sonner";
import { SubscriptionBanner } from "@/components/dashboard/SubscriptionBanner";
import { LogoutButton } from "@/components/dashboard/LogoutButton";
import { useAuth } from "@/lib/auth-context";
import { useSchool } from "@/lib/supabase-data";

export const Route = createFileRoute("/principal")({
  component: PrincipalLayout,
});

const nav: NavItem[] = [
  { label: "Overview", to: "/principal", icon: LayoutDashboard },
  { label: "AI Assistant", to: "/principal/ai-assistant", icon: Sparkles },
  { label: "School Website", to: "/principal/homepage", icon: Palette },
  { label: "Branding", to: "/principal/branding", icon: Palette },
  { label: "Teachers", to: "/principal/teachers", icon: Users },
  { label: "Subjects", to: "/principal/subjects", icon: BookOpen },
  { label: "Classes", to: "/principal/classes", icon: School },
  { label: "Finance Staff", to: "/principal/finance-staff", icon: Wallet },
  { label: "Fee Structures", to: "/principal/fee-structures", icon: ListChecks },
  { label: "Fee Overrides", to: "/principal/fee-overrides", icon: ShieldQuestion },
  { label: "Reminder Settings", to: "/principal/reminders", icon: BellRing },
  { label: "WhatsApp Integration", to: "/principal/whatsapp", icon: MessageCircle },
  { label: "Communication Settings", to: "/principal/communication-settings", icon: MessageSquare },
  { label: "Website Address", to: "/principal/custom-domain", icon: Globe },
  { label: "Report Card Settings", to: "/principal/report-card-settings", icon: FileSpreadsheet },
  { label: "House System", to: "/principal/house-system", icon: Flag },
  { label: "School Calendar", to: "/principal/calendar", icon: CalendarDays },
  { label: "Admissions", to: "/principal/admissions", icon: ClipboardCheck },
  { label: "Pupils & Payments", to: "/principal/pupils", icon: GraduationCap },
  { label: "Report Cards", to: "/principal/report-cards", icon: ClipboardList },
  { label: "Subscription & Payment", to: "/principal/subscription-payment", icon: Wallet },
  { label: "Exams", to: "/principal/exams", icon: ClipboardCheck },
  { label: "Account Settings", to: "/principal/settings", icon: Settings },
];

function PrincipalLayout() {
  const { session } = useAuth();
  const { data: school } = useSchool(session?.schoolId ?? null);

  // Fee management items are hidden unless the owner has enabled principal_fee_access
  const feeAccessEnabled = (school as any)?.principal_fee_access ?? false;
  const feeRoutes = ["/principal/fee-structures", "/principal/fee-overrides", "/principal/finance-staff"];
  const baseNav = feeAccessEnabled ? nav : nav.filter((item) => !feeRoutes.includes(item.to));
  // A principal with no campus in a multi-campus school is the School Manager.
  const isManager = (school as any)?.multi_campus_enabled === true && !session?.campusId;
  const isCampusHead = (school as any)?.school_type === "combined" && !!session?.campusId;
  // Principals only see their own campus. The all-campuses overview and the
  // school licence payment belong to the owner.
  const visibleNav = baseNav.filter((i) => i.to !== "/principal/subscription-payment");

  return (
    <RoleGuard allowed={["principal"]} loginPath="/login">
      <DashboardShell
        roleLabel={isManager && (school as any)?.school_type !== "combined" ? "School Manager" : isCampusHead ? "Head Teacher" : "Principal"}
        nav={visibleNav}
        footer={
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <VerifiedBadge size={30} tone="gold" />
              <div className="leading-tight">
                <div className="text-sm font-medium">{session?.name ?? "Principal"}</div>
                <div className="text-[11px] text-navy-foreground/60">{school?.name ?? "School"}</div>
              </div>
            </div>
            {session?.alsoPrincipal ? (
              <Link
                to="/dashboard/owner"
                className="flex items-center gap-2 rounded-lg border border-sidebar-border/60 px-3 py-2 text-sm font-medium text-navy-foreground hover:bg-sidebar-accent/60"
              >
                <ArrowLeftRight className="size-4" /> Switch to Owner view
              </Link>
            ) : null}
            {session?.alsoTeacher ? (
              <Link
                to="/teacher"
                className="flex items-center gap-2 rounded-lg border border-sidebar-border/60 px-3 py-2 text-sm font-medium text-navy-foreground hover:bg-sidebar-accent/60"
              >
                <ArrowLeftRight className="size-4" /> Switch to Teacher view
              </Link>
            ) : null}
            <LogoutButton
              redirectPath="/login"
              className="justify-start rounded-lg border border-sidebar-border/60 bg-sidebar-accent/30 px-3 font-medium text-navy-foreground hover:bg-sidebar-accent/60"
            />
          </div>
        }
      >
        <SubscriptionBanner />
        <Outlet />
        <Toaster />
      </DashboardShell>
    </RoleGuard>
  );
}
