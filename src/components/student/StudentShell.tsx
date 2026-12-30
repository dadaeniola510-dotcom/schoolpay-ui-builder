import { TermPill } from "@/components/term/TermUi";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  BookOpen,
  Bot,
  Calculator,
  ClipboardList,
  FileQuestion,
  LayoutDashboard,
  Menu,
  Settings,
  X, CalendarClock,
} from "lucide-react";
import { useState, type ReactNode } from "react";

import {
  BrandingScope,
  SchoolBrandMark,
  PoweredByFooter,
} from "@/components/brand/BrandingScope";
import { LogoutButton } from "@/components/dashboard/LogoutButton";
import { useSchoolBranding } from "@/lib/branding-hooks";
import { useStudent } from "@/components/student/context";
import { cn } from "@/lib/utils";

type NavEntry = { to: string; label: string; icon: typeof Bot; soon?: boolean };

// Launch with the essentials; the rest are marked "Soon" and are added after launch.
const nav: NavEntry[] = [
  { to: "/student", label: "Dashboard", icon: LayoutDashboard },
  { to: "/student/assignments", label: "Assignments", icon: ClipboardList },
  { to: "/student/notes", label: "Notes", icon: BookOpen },
  { to: "/student/timetable", label: "Timetable", icon: CalendarClock },
  { to: "/student/exams", label: "Exams", icon: ClipboardList },
  { to: "/student/ai-assistant", label: "AI Study Assistant", icon: Bot },
  { to: "/student/past-questions", label: "Past Questions", icon: FileQuestion },
  { to: "/student/calculator", label: "Calculator", icon: Calculator },
  { to: "/student/settings", label: "Settings", icon: Settings },
];

// Young pupils (often on a parent's phone) see only a few big, simple things.
const littleNav: NavEntry[] = [
  { to: "/student", label: "Home", icon: LayoutDashboard },
  { to: "/student/assignments", label: "My Homework", icon: ClipboardList },
  { to: "/student/exams", label: "My Tests", icon: ClipboardList },
  { to: "/student/ai-assistant", label: "Learning Helper", icon: Bot, soon: true },
];

function NavList({ onNavigate }: { onNavigate?: (() => void) | undefined }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { isLittle } = useStudent();

  return (
    <nav className="flex flex-col gap-1">
      {(isLittle ? littleNav : nav).map(({ to, label, icon: Icon, soon }) => {
        const active = to === "/student" ? pathname === "/student" : pathname.startsWith(to);
        if (soon) {
          return (
            <div key={to} className="flex cursor-not-allowed items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-parchment/35" aria-disabled="true">
              <Icon className="size-4 shrink-0" strokeWidth={1.8} />
              <span className="truncate">{label}</span>
              <span className="ml-auto rounded-full bg-parchment/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide">Soon</span>
            </div>
          );
        }
        return (
          <Link
            key={to}
            to={to}
            onClick={onNavigate}
            className={cn(
              "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors",
              active
                ? "bg-brass-gold/15 text-brass-gold-soft"
                : "text-parchment/70 hover:bg-parchment/5 hover:text-parchment",
            )}
          >
            <Icon className="size-4 shrink-0" strokeWidth={1.8} />
            <span className="truncate">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function SidebarBody({ onNavigate }: { onNavigate?: (() => void) | undefined }) {
  const { pupil, className } = useStudent();
  const { branding } = useSchoolBranding();
  return (
    <div className="flex h-full flex-col justify-between p-5">
      <div>
        <Link to="/student" onClick={onNavigate}>
          <SchoolBrandMark branding={branding} className="text-parchment" />
        </Link>

        <p className="mt-6 mb-2 px-3 text-[11px] tracking-[0.14em] text-parchment/40 uppercase">
          Pupil
        </p>
        <NavList onNavigate={onNavigate} />
      </div>

      <div className="space-y-3">
        <div className="rounded-2xl border border-parchment/10 bg-parchment/5 p-4">
          <p className="text-sm font-medium text-parchment">
            {pupil ? `${pupil.first_name ?? ""} ${pupil.last_name ?? ""}`.trim() : "Pupil"}
          </p>
          <p className="text-xs text-parchment/60">{className ?? "Not assigned"}</p>
          <p className="mt-2 font-mono text-[11px] tracking-tight text-brass-gold-soft">
            {pupil?.admission_no ?? "—"}
          </p>
        </div>
        <LogoutButton
          redirectPath="/login"
          className="text-parchment/70 hover:bg-parchment/10 hover:text-parchment"
        />
        <PoweredByFooter branding={branding} />
      </div>
    </div>
  );
}

export function StudentShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const { branding } = useSchoolBranding();

  return (
    <BrandingScope roleLabel="Student Portal" className="min-h-screen bg-parchment font-sans text-ink-navy">
      <aside className="fixed inset-y-0 left-0 hidden w-64 bg-ink-navy lg:block">
        <SidebarBody />
      </aside>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            aria-label="Close menu"
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-ink-navy/60"
          />
          <div className="absolute inset-y-0 left-0 w-72 bg-ink-navy">
            <button
              aria-label="Close menu"
              onClick={() => setOpen(false)}
              className="absolute top-5 right-4 text-parchment/70"
            >
              <X className="size-5" />
            </button>
            <SidebarBody onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}

      <div className="lg:pl-64">
        <header className="flex items-center gap-3 border-b border-hairline bg-parchment/80 px-4 py-3 backdrop-blur lg:hidden">
          <button aria-label="Open menu" onClick={() => setOpen(true)} className="text-ink-navy">
            <Menu className="size-5" />
          </button>
          <SchoolBrandMark branding={branding} className="text-ink-navy" />
          <TermPill className="ml-auto" />
        </header>
        <div className="fixed right-6 top-4 z-30 hidden lg:block">
          <TermPill />
        </div>

        <main className="load-fade mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-10">
          {children}
        </main>
      </div>
    </BrandingScope>
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-3xl tracking-tight text-ink-navy sm:text-4xl">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-2xl text-sm text-slate">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
}: {
  icon: typeof BookOpen;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="surface-card flex flex-col items-center px-6 py-14 text-center">
      <span className="mb-4 grid size-12 place-items-center rounded-full bg-parchment text-brass-gold">
        <Icon className="size-5" strokeWidth={1.8} />
      </span>
      <p className="font-display text-xl text-ink-navy">{title}</p>
      <p className="mt-1.5 max-w-sm text-sm text-slate">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
