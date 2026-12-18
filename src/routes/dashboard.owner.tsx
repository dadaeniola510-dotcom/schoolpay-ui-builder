import { createFileRoute, Outlet } from "@tanstack/react-router";
import { LayoutDashboard, Users, FileBarChart, Building2, School, ClipboardCheck, Palette, Settings } from "lucide-react";

import { DashboardShell, type NavItem } from "@/components/dashboard/DashboardShell";
import { RoleGuard } from "@/components/dashboard/RoleGuard";
import { Navigate } from "@tanstack/react-router";
import { useMySchool } from "@/lib/supabase-data";
import { VerifiedBadge } from "@/components/brand/VerifiedBadge";
import { Toaster } from "@/components/ui/sonner";
import { SubscriptionBanner } from "@/components/dashboard/SubscriptionBanner";
import { LogoutButton } from "@/components/dashboard/LogoutButton";
import { useAuth } from "@/lib/auth-context";
import { useSchool } from "@/lib/supabase-data";

const nav: NavItem[] = [
  { label: "Overview", to: "/dashboard/owner", icon: LayoutDashboard },
  { label: "Staff", to: "/dashboard/owner/staff", icon: Users },
  { label: "Campuses", to: "/dashboard/owner/campuses", icon: Building2 },
  { label: "Classes", to: "/dashboard/owner/classes", icon: School },
  { label: "Branding", to: "/dashboard/owner/branding", icon: Palette },
  { label: "Reports", to: "/dashboard/owner/reports", icon: FileBarChart },
  { label: "Exams", to: "/dashboard/owner/exams", icon: ClipboardCheck },
  { label: "Account Settings", to: "/dashboard/owner/settings", icon: Settings },
];

export const Route = createFileRoute("/dashboard/owner")({
  component: OwnerLayout,
});

function OwnerLayout() {
  const { data: mySchool } = useMySchool();
  const { session } = useAuth();
  const { data: school } = useSchool(session?.schoolId ?? null);
  if (mySchool && (mySchool.status === "pending" || mySchool.status === "rejected")) {
    return <Navigate to="/waiting-room" />;
  }
  return (
    <RoleGuard allowed={["owner"]} loginPath="/login">
      <DashboardShell
        roleLabel="School Owner"
        nav={nav}
        footer={
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <VerifiedBadge size={26} tone="gold" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-navy-foreground">{session?.name ?? "Owner"}</p>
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
        <SubscriptionBanner />
        <Outlet />
        <Toaster />
      </DashboardShell>
    </RoleGuard>
  );
}
