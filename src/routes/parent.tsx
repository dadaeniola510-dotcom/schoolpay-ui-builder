import { TermPill } from "@/components/term/TermUi";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import {
  CalendarDays,
  CreditCard,
  GraduationCap,
  LayoutDashboard,
  Plus,
  Settings,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import {
  BrandingScope,
  SchoolBrandMark,
  PoweredByFooter,
} from "@/components/brand/BrandingScope";
import { useSchoolBranding } from "@/lib/branding-hooks";
import { ParentProvider, useParent } from "@/components/parent/context";
import { AddChildDialog } from "@/components/parent/add-child-dialog";
import { RoleGuard } from "@/components/dashboard/RoleGuard";
import { LogoutButton } from "@/components/dashboard/LogoutButton";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/parent")({
  head: () => ({
    meta: [
      { title: "Parent Dashboard — SchoolPay Lite" },
      {
        name: "description",
        content:
          "Pay school fees, follow attendance, homework and report cards for every child in one place.",
      },
      { property: "og:title", content: "Parent Dashboard — SchoolPay Lite" },
      {
        property: "og:description",
        content:
          "Pay school fees, follow attendance, homework and report cards for every child in one place.",
      },
    ],
  }),
  component: ParentLayout,
});

const nav = [
  { to: "/parent", label: "Overview", icon: LayoutDashboard, exact: true },
  { to: "/parent/fees", label: "Fees", icon: Wallet, exact: false },
  { to: "/parent/plans", label: "Plans", icon: CreditCard, exact: false },
  { to: "/parent/school", label: "School", icon: CalendarDays, exact: false },
  { to: "/parent/reports", label: "Reports", icon: GraduationCap, exact: false },
  { to: "/parent/settings", label: "Settings", icon: Settings, exact: false },
] as const;

function ParentLayout() {
  const { branding } = useSchoolBranding();
  return (
    <>
    <RoleGuard allowed={["parent"]} loginPath="/login">
      <ParentProvider>
        <BrandingScope roleLabel="Parent Portal" className="min-h-screen bg-parchment text-navy">
        <aside className="fixed inset-y-0 left-0 z-20 hidden w-[15.5rem] flex-col bg-navy px-5 py-6 lg:flex">
          <SchoolBrandMark branding={branding} subtitle="Parent portal" className="text-parchment" />

          <nav className="mt-8 flex flex-1 flex-col gap-1">
            {nav.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                activeOptions={{ exact: item.exact }}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-parchment/70 transition-colors hover:bg-parchment/10 hover:text-parchment data-[status=active]:bg-brass data-[status=active]:text-navy"
              >
                <item.icon className="h-4 w-4 shrink-0" />
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="space-y-3">
            <AddChildDialog
              trigger={
                <Button
                  variant="outline"
                  className="w-full justify-start rounded-xl border-parchment/25 bg-transparent text-parchment hover:bg-parchment/10 hover:text-parchment"
                >
                  <Plus className="mr-2 h-4 w-4" /> Add another child
                </Button>
              }
            />
            <LogoutButton
              redirectPath="/login"
              className="text-parchment/70 hover:bg-parchment/10 hover:text-parchment"
            />
            <PoweredByFooter branding={branding} />
          </div>
        </aside>

        <div className="fixed right-3 top-3 z-30 flex items-center gap-2 lg:right-6 lg:top-4">
          <TermPill className="hidden sm:inline-flex" />
          <NotificationBell />
        </div>
        <div className="lg:pl-[15.5rem]">
          <ChildSwitcher />
          <main className="px-4 pb-28 pt-5 sm:px-6 lg:px-10 lg:pb-14">
            <Outlet />
          </main>
        </div>

        <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-slate/20 bg-navy px-1 py-1.5 lg:hidden">
          {nav.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              activeOptions={{ exact: item.exact }}
              className="flex min-w-0 flex-col items-center gap-1 rounded-lg px-1 py-1.5 text-[0.65rem] text-parchment/60 data-[status=active]:text-brass"
            >
              <item.icon className="h-5 w-5 shrink-0" />
              <span className="truncate">{item.label}</span>
            </Link>
          ))}
        </nav>
      </BrandingScope>
      </ParentProvider>
    </RoleGuard>
    <Toaster />
    </>
  );
}

function ChildSwitcher() {
  const { children, activeChildId, setActiveChildId, activeChild } = useParent();

  return (
    <header className="sticky top-0 z-10 border-b border-slate/20 bg-parchment/95 px-4 py-3 backdrop-blur sm:px-6 lg:px-10">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="min-w-0">
          <p className="truncate font-display text-lg text-navy sm:text-xl">{activeChild.name}</p>
          <p className="truncate text-xs text-slate">
            <span className="font-mono">{activeChild.studentId}</span> · {activeChild.className}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <AddChildDialog
            trigger={
              <Button
                variant="outline"
                size="sm"
                className="rounded-full border-slate/30 bg-white text-navy"
              >
                <Plus className="h-4 w-4 sm:mr-1" />
                <span className="hidden sm:inline">Add child</span>
              </Button>
            }
          />
        </div>
      </div>

      {children.length > 1 ? (
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {children.map((child) => (
            <button
              key={child.id}
              type="button"
              onClick={() => setActiveChildId(child.id)}
              className={cn(
                "flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors",
                child.id === activeChildId
                  ? "border-navy bg-navy text-parchment"
                  : "border-slate/25 bg-white text-slate hover:border-navy/40",
              )}
            >
              <span
                className={cn(
                  "grid h-6 w-6 shrink-0 place-items-center rounded-full text-[0.65rem] font-semibold",
                  child.id === activeChildId ? "bg-brass text-navy" : "bg-parchment text-navy",
                )}
              >
                {child.initials}
              </span>
              {child.name.split(" ")[0]}
            </button>
          ))}
        </div>
      ) : null}
    </header>
  );
}
