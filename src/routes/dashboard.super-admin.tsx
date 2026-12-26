import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  BookOpen,
  ClipboardCheck,
  CreditCard,
  LayoutDashboard,
  Menu,
  ScrollText,
  School,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Flag,
  Landmark,
  TrendingUp,
} from "lucide-react";

import { VerifiedBadge } from "@/components/brand/VerifiedBadgeSuperAdmin";
import { RoleGuard } from "@/components/dashboard/RoleGuard";
import { LogoutButton } from "@/components/dashboard/LogoutButton";
import { DeleteAccountDialog } from "@/components/dashboard/DeleteAccountDialog";
import { useAuth } from "@/lib/auth-context";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Toaster } from "@/components/ui/sonner";
import { FlaggedReversals, PaymentSettings } from "@/components/superadmin/platform-pages";
import { DashboardHome } from "@/components/superadmin/overview";
import {
  AllSchools,
  AuditLog,
  ManageStaff,
  PendingApprovals,
  PlatformTotals,
  SharedLibrary,
  SubscriptionPayments,
} from "@/components/superadmin/sections";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/dashboard/super-admin")({
  head: () => ({
    meta: [
      { title: "Super Admin — SchoolPay Lite" },
      {
        name: "description",
        content:
          "Platform control for SchoolPay Lite: school approvals, licence payments, platform totals, audit log and staff accounts.",
      },
      { property: "og:title", content: "Super Admin — SchoolPay Lite" },
      {
        property: "og:description",
        content:
          "Approve schools, review documents, track platform totals and manage Admin accounts.",
      },
    ],
  }),
  component: SuperAdminDashboard,
});

const nav = [
  { key: "home", label: "Dashboard", icon: LayoutDashboard },
  { key: "approvals", label: "Approvals", icon: ClipboardCheck },
  { key: "schools", label: "Schools", icon: School },
  { key: "totals", label: "Platform Totals", icon: TrendingUp },
  { key: "payments", label: "Subscriptions", icon: CreditCard },
  { key: "paysettings", label: "Payment Settings", icon: Landmark },
  { key: "reversals", label: "Flagged Reversals", icon: Flag },
  { key: "audit", label: "Audit Log", icon: ScrollText },
  { key: "library", label: "Shared Library", icon: BookOpen },
  { key: "settings", label: "Settings", icon: Settings },
] as const;

type NavKey = (typeof nav)[number]["key"] | "staff";

function SidebarBody({
  active,
  onSelect,
}: {
  active: NavKey;
  onSelect: (key: NavKey) => void;
}) {
  const { session } = useAuth();
  const staffName = session?.name ?? "Super Admin";
  const staffInitials = staffName.split(" ").map((p: string) => p[0]).join("").slice(0, 2).toUpperCase();
  const itemClass = (isActive: boolean) =>
    cn(
      "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors",
      isActive
        ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2px_0_0_0_var(--sidebar-primary)]"
        : "text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
    );

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex items-center gap-3 border-b border-sidebar-border px-5 py-5">
        <VerifiedBadge size={30} />
        <div>
          <p className="font-display text-base leading-tight">
            <span className="font-semibold">SchoolPay</span> <span className="text-sidebar-primary">Lite</span>
          </p>
          <p className="text-[10px] uppercase tracking-[0.18em] text-sidebar-foreground/60">
            Super Admin
          </p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto p-3">
        {nav.map((item) => {
          const Icon = item.icon;
          return (
            <button key={item.key} onClick={() => onSelect(item.key)} className={itemClass(item.key === active)}>
              <Icon className="h-4 w-4 shrink-0" />
              <span className="flex-1">{item.label}</span>
            </button>
          );
        })}

        <div className="!mt-5 border-t border-sidebar-border pt-4">
          <p className="px-3 pb-2 text-[10px] uppercase tracking-[0.18em] text-sidebar-primary/80">
            Super Admin only
          </p>
          <button
            onClick={() => onSelect("staff")}
            className={cn(
              itemClass(active === "staff"),
              "border border-sidebar-primary/40 bg-sidebar-primary/10",
            )}
          >
            <ShieldCheck className="h-4 w-4 shrink-0 text-sidebar-primary" />
            <span className="flex-1">Manage Staff</span>
            <span className="rounded-full border border-sidebar-primary/50 px-2 py-0.5 text-[10px] uppercase tracking-wide text-sidebar-primary">
              Exclusive
            </span>
          </button>
        </div>
      </nav>

      <div className="border-t border-sidebar-border px-5 py-4">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-sidebar-accent text-xs font-semibold">
            {staffInitials}
          </span>
          <div>
            <p className="text-sm font-medium">{staffName}</p>
            <p className="num text-[11px] text-sidebar-foreground/60">{session?.email ?? ""}</p>
          </div>
        </div>
        <LogoutButton
          redirectPath="/staff-login"
          className="mt-3 text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground"
        />
      </div>
    </div>
  );
}

function SettingsPanel() {
  const { session } = useAuth();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold">Account Settings</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">Your profile and account security.</p>
      </div>

      <div className="rounded-xl border border-border bg-card p-6">
        <h2 className="font-display text-lg font-semibold">Profile</h2>
        <dl className="mt-4 space-y-3 text-sm">
          <div className="flex items-center justify-between border-b border-border pb-2.5">
            <dt className="text-muted-foreground">Name</dt>
            <dd className="font-medium">{session?.name ?? "—"}</dd>
          </div>
          <div className="flex items-center justify-between border-b border-border pb-2.5">
            <dt className="text-muted-foreground">Email</dt>
            <dd className="font-medium">{session?.email ?? "—"}</dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-muted-foreground">Role</dt>
            <dd className="font-medium capitalize">{session?.role ?? "—"}</dd>
          </div>
        </dl>
      </div>

      <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6">
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
          <ShieldAlert className="size-5 text-destructive" /> Danger zone
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Permanently removes your admin login and personal data. Platform records and school data
          are preserved. This action cannot be undone.
        </p>
        <div className="mt-4">
          <DeleteAccountDialog
            redirectPath="/staff-login"
            triggerLabel="Delete my account"
            accountLabel="your admin"
          />
        </div>
      </div>
    </div>
  );
}

function SuperAdminDashboard() {
  const [active, setActive] = useState<NavKey>("home");
  const [open, setOpen] = useState(false);

  const select = (key: NavKey) => {
    setActive(key);
    setOpen(false);
  };

  return (
    <RoleGuard allowed={["super_admin", "admin"]} loginPath="/staff-login">
    <div className="min-h-screen bg-parchment">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 lg:block">
        <SidebarBody active={active} onSelect={select} />
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-border bg-card px-4 py-3 lg:hidden">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-border"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </SheetTrigger>
            <SheetContent side="left" className="w-72 border-0 p-0">
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <SidebarBody active={active} onSelect={select} />
            </SheetContent>
          </Sheet>
          <VerifiedBadge size={26} tone="navy-on-parchment" />
          <div>
            <p className="font-display text-sm leading-tight">
              <span className="font-semibold">SchoolPay</span> Lite
            </p>
            <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Super Admin</p>
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-5 py-8 lg:px-10">
          {active === "home" && <DashboardHome />}
          {active === "approvals" && <PendingApprovals />}
          {active === "schools" && <AllSchools />}
          {active === "totals" && <PlatformTotals />}
          {active === "audit" && <AuditLog />}
          {active === "library" && <SharedLibrary />}
          {active === "payments" && <SubscriptionPayments />}
          {active === "paysettings" && <PaymentSettings />}
          {active === "reversals" && <FlaggedReversals />}
          {active === "staff" && <ManageStaff />}
          {active === "settings" && <SettingsPanel />}
        </main>
      </div>
      <Toaster />
    </div>
    </RoleGuard>
  );
}
