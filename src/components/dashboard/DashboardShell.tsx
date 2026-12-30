import { TermPill } from "@/components/term/TermUi";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { Link, useRouterState } from "@tanstack/react-router";
import { Menu, MoreHorizontal, X } from "lucide-react";
import { useState, type ComponentType, type ReactNode } from "react";

import {
  BrandingScope,
  SchoolBrandMark,
  PoweredByFooter,
} from "@/components/brand/BrandingScope";
import { useSchoolBranding } from "@/lib/branding-hooks";
import { cn } from "@/lib/utils";

export type NavItem = {
  label: string;
  to: string;
  icon: ComponentType<{ className?: string }>;
  locked?: boolean;
};

/**
 * Fixed navy sidebar + parchment content area, shared by every role dashboard.
 */
export function DashboardShell({
  roleLabel,
  nav,
  footer,
  children,
}: {
  roleLabel: string;
  nav: NavItem[];
  footer?: ReactNode;
  children: ReactNode;
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [open, setOpen] = useState(false);
  const { branding } = useSchoolBranding();

  const sidebar = (
    <div className="flex h-full flex-col bg-navy text-navy-foreground">
      <div className="px-5 py-6">
        <SchoolBrandMark branding={branding} subtitle={roleLabel} />
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-6">
        {nav.map((item) => {
          const active = pathname === item.to;
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setOpen(false)}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
                active
                  ? "bg-sidebar-accent text-navy-foreground shadow-[inset_2px_0_0_0_var(--gold)]"
                  : "text-navy-foreground/72 hover:bg-sidebar-accent/60 hover:text-navy-foreground",
              )}
            >
              <Icon className={cn("size-4", active ? "text-gold" : "opacity-70")} />
              <span className="truncate">{item.label}</span>
              {item.locked ? (
                <span className="ml-auto rounded-full border border-sidebar-border px-1.5 py-0.5 text-[10px] uppercase tracking-wider opacity-70">
                  Locked
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-sidebar-border px-5 py-4">
        {footer}
        <PoweredByFooter branding={branding} className="mt-3" />
      </div>
    </div>
  );

  return (
    <BrandingScope roleLabel={roleLabel} className="min-h-screen bg-parchment">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[264px] lg:block">{sidebar}</aside>

      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            aria-label="Close navigation"
            className="absolute inset-0 bg-navy/50"
            onClick={() => setOpen(false)}
          />
          <div className="animate-soft-fade absolute inset-y-0 left-0 w-[264px]">{sidebar}</div>
        </div>
      ) : null}

      <div className="min-w-0 max-w-full overflow-x-clip lg:pl-[264px]">
        <header className="flex items-center gap-2 border-b border-hairline bg-parchment/90 px-4 py-3 backdrop-blur lg:hidden">
          <button
            onClick={() => setOpen((v) => !v)}
            aria-label="Toggle navigation"
            className="rounded-md border border-hairline bg-card p-2"
          >
            {open ? <X className="size-4" /> : <Menu className="size-4" />}
          </button>
          <SchoolBrandMark branding={branding} subtitle={roleLabel} className="min-w-0 flex-1" />
          <TermPill compact className="shrink-0" />
          <NotificationBell />
        </header>
        <div className="fixed right-6 top-4 z-30 hidden items-center gap-2 lg:flex">
          <TermPill />
          <NotificationBell />
        </div>
        <main className="mx-auto w-full min-w-0 max-w-[1180px] px-4 pb-28 pt-7 sm:px-7 sm:py-9 lg:pb-9">{children}</main>
      </div>

      {/* App-style bottom tab bar on phones */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-hairline bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        <ul className="mx-auto flex max-w-md items-stretch justify-around">
          {nav.filter((n) => !n.locked).slice(0, 4).map((item) => {
            const active = pathname === item.to;
            const Icon = item.icon;
            return (
              <li key={item.to} className="flex-1">
                <Link
                  to={item.to}
                  className={cn(
                    "flex flex-col items-center gap-0.5 px-1 py-2 text-[11px] font-medium",
                    active ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  <Icon className={cn("size-5", active && "text-gold")} />
                  <span className="max-w-full truncate">{item.label}</span>
                </Link>
              </li>
            );
          })}
          <li className="flex-1">
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="flex w-full flex-col items-center gap-0.5 px-1 py-2 text-[11px] font-medium text-muted-foreground"
            >
              <MoreHorizontal className="size-5" />
              <span>More</span>
            </button>
          </li>
        </ul>
      </nav>
    </BrandingScope>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="animate-load-fade mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-[26px] font-semibold sm:text-[30px]">{title}</h1>
        {description ? (
          <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
