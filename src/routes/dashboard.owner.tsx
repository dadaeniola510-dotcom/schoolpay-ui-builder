import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { LayoutDashboard, Users, FileBarChart, Building2, School, ClipboardCheck, Palette, Globe, Settings, Network, ArrowLeftRight, LayoutTemplate, Wallet, MessageCircle } from "lucide-react";

import { DashboardShell, type NavItem } from "@/components/dashboard/DashboardShell";
import { RoleGuard } from "@/components/dashboard/RoleGuard";
import { Navigate } from "@tanstack/react-router";
import { useMySchool } from "@/lib/supabase-data";
import { VerifiedBadge } from "@/components/brand/VerifiedBadge";
import { Toaster } from "@/components/ui/sonner";
import { SubscriptionBanner } from "@/components/dashboard/SubscriptionBanner";
import { LogoutButton } from "@/components/dashboard/LogoutButton";
import { useAuth } from "@/lib/auth-context";
import { useCampuses, useSchool } from "@/lib/supabase-data";

const nav: NavItem[] = [
  { label: "Overview", to: "/dashboard/owner", icon: LayoutDashboard },
  { label: "Staff", to: "/dashboard/owner/staff", icon: Users },
  { label: "Campuses", to: "/dashboard/owner/campuses", icon: Building2 },
  { label: "Classes", to: "/dashboard/owner/classes", icon: School },
  { label: "School Website", to: "/dashboard/owner/website", icon: LayoutTemplate },
  { label: "Branding", to: "/dashboard/owner/branding", icon: Palette },
  { label: "Website Address", to: "/dashboard/owner/website-address", icon: Globe },
  { label: "Reports", to: "/dashboard/owner/reports", icon: FileBarChart },
  { label: "SMS & Credits", to: "/dashboard/owner/messages", icon: MessageCircle },
  { label: "Licence & Payment", to: "/dashboard/owner/subscription-payment", icon: Wallet },
  { label: "Account Settings", to: "/dashboard/owner/settings", icon: Settings },
];

export const Route = createFileRoute("/dashboard/owner")({
  component: OwnerLayout,
});

function OwnerLayout() {
  const { data: mySchool } = useMySchool();
  const { session } = useAuth();
  const { data: school } = useSchool(session?.schoolId ?? null);
  const { data: campusRows } = useCampuses(session?.schoolId ?? null);
  if (mySchool && (mySchool.status === "pending" || mySchool.status === "rejected")) {
    return <Navigate to="/waiting-room" />;
  }
  const multi = (school as any)?.multi_campus_enabled === true;
  const combined = (campusRows ?? []).some((c: any) => c.section);
  // Sections (combined school, one site) are not "campuses": hide the Campuses page for them.
  const ownerNav = multi
    ? [
        ...nav.slice(0, 1),
        { label: combined ? "Sections Overview" : "Campuses Overview", to: "/dashboard/owner/campuses-overview", icon: Network },
        ...nav.slice(1).filter((n) => !(combined && n.to === "/dashboard/owner/campuses")),
      ]
    : nav.filter((n) => n.to !== "/dashboard/owner/campuses");
  return (
    <RoleGuard allowed={["owner"]} loginPath="/login">
      <DashboardShell
        roleLabel={session?.alsoPrincipal ? (((school as any)?.multi_campus_enabled && (school as any)?.school_type !== "combined") ? "Owner & School Manager" : "Owner & Principal") : "School Owner"}
        nav={ownerNav}
        footer={
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <VerifiedBadge size={26} tone="gold" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-navy-foreground">{session?.name ?? "Owner"}</p>
                <p className="truncate text-xs text-navy-foreground/65">{school?.name ?? "School"}</p>
              </div>
            </div>
            {session?.alsoPrincipal ? (
              <Link
                to="/principal"
                className="flex items-center gap-2 rounded-lg border border-sidebar-border/60 px-3 py-2 text-sm font-medium text-navy-foreground hover:bg-sidebar-accent/60"
              >
                <ArrowLeftRight className="size-4" /> Switch to {((school as any)?.multi_campus_enabled && (school as any)?.school_type !== "combined") ? "School Manager" : "Principal"} view
              </Link>
            ) : null}
            <LogoutButton
              redirectPath="/login"
              className="text-navy-foreground/70 hover:bg-sidebar-accent/60 hover:text-navy-foreground"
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
