import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import {
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  FileText,
  GraduationCap,
  Menu,
  NotebookPen,
  Settings,
  Sparkles,
  Trophy,
  Users,
  X, CalendarClock,
} from "lucide-react";

import { VerifiedBadge } from "@/components/VerifiedBadgeTeacher";
import {
  BrandingScope,
  SchoolBrandMark,
  PoweredByFooter,
} from "@/components/brand/BrandingScope";
import { useSchoolBranding } from "@/lib/branding-hooks";
import { Toaster } from "@/components/ui/sonner";
import { RoleGuard } from "@/components/dashboard/RoleGuard";
import { LogoutButton } from "@/components/dashboard/LogoutButton";
import { useApp } from "@/lib/app-state";
import { useAuth } from "@/lib/auth-context";
import { useSchool, useTeacherFlags } from "@/lib/supabase-data";

export const Route = createFileRoute("/teacher")({
  head: () => ({
    meta: [
      { title: "Teacher Dashboard — SchoolPay Lite" },
      {
        name: "description",
        content:
          "Teach, mark and record: classes, pupils, attendance, scores, homework and notes in one place.",
      },
      { property: "og:title", content: "Teacher Dashboard — SchoolPay Lite" },
      {
        property: "og:description",
        content:
          "Teach, mark and record: classes, pupils, attendance, scores, homework and notes in one place.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TeacherLayout,
});

const nav = [
  { to: "/teacher", label: "My Classes & Subjects", icon: BookOpen, exact: true },
  { to: "/teacher/pupils", label: "Pupils", icon: Users, requiresClass: true },
  { to: "/teacher/attendance", label: "Attendance", icon: ClipboardCheck, classTeacher: true },
  { to: "/teacher/scores", label: "Scores & Report Cards", icon: GraduationCap, requiresSubjects: true },
  { to: "/teacher/homework", label: "Homework Assignments", icon: NotebookPen, requiresSubjects: true },
  { to: "/teacher/house-points", label: "House Points", icon: Trophy, house: true },
  { to: "/teacher/timetable", label: "My Timetable", icon: CalendarClock },
  { to: "/teacher/calendar", label: "School Calendar", icon: CalendarDays },
  { to: "/teacher/exams", label: "Exams", icon: ClipboardCheck },
  { to: "/teacher/notes", label: "Notes", icon: FileText },
  { to: "/teacher/ai-assistant", label: "AI Assistant", icon: Sparkles },
  { to: "/teacher/settings", label: "Account Settings", icon: Settings },
] as const;

function TeacherLayout() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: school } = useSchool(schoolId);
  const flags = useTeacherFlags(schoolId, session?.userId ?? null);
  const { branding } = useSchoolBranding();
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const items = nav.filter((item) => {
    if ("classTeacher" in item && item.classTeacher && !flags.isClassTeacher) return false;
    if ("requiresClass" in item && item.requiresClass && !flags.isClassTeacher) return false;
    if ("requiresSubjects" in item && item.requiresSubjects && !flags.hasSubjects) return false;
    if ("house" in item && item.house && !flags.houseSystemEnabled) return false;
    return true;
  });

  const isActive = (to: string, exact?: boolean) =>
    exact ? pathname === to || pathname === `${to}/` : pathname.startsWith(to);

  return (
    <>
    <RoleGuard allowed={["teacher"]} loginPath="/login">
    <BrandingScope roleLabel="Teacher Portal" className="min-h-screen bg-parchment">
      {/* Mobile top bar */}
      <div className="flex items-center justify-between border-b border-hairline bg-ink-navy px-4 py-3 lg:hidden">
        <SchoolBrandMark branding={branding} subtitle="Teacher" className="text-parchment" />
        <button
          type="button"
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          onClick={() => setMobileOpen((v) => !v)}
          className="rounded-lg p-2 text-parchment/80 transition-colors hover:bg-white/10"
        >
          {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>

      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[264px] flex-col bg-ink-navy ${
          mobileOpen ? "flex" : "hidden"
        } lg:flex`}
      >
        <div className="px-6 py-7">
          <SchoolBrandMark branding={branding} subtitle="Teacher" className="text-parchment" />
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
          {items.map((item) => {
            const active = isActive(item.to, "exact" in item ? item.exact : false);
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors duration-200 ${
                  active
                    ? "bg-white/10 text-parchment"
                    : "text-parchment/65 hover:bg-white/5 hover:text-parchment"
                }`}
              >
                <item.icon
                  className={`size-4 shrink-0 ${active ? "text-brass" : "text-parchment/50"}`}
                />
                <span className="leading-snug">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-white/10 px-5 py-5">
          <div className="flex items-center justify-between gap-3 text-xs text-parchment/75">
            <span>House System</span>
            <span className={`font-medium ${flags.houseSystemEnabled ? "text-brass" : "text-parchment/50"}`}>
              {flags.houseSystemEnabled ? "Enabled" : "Disabled"}
            </span>
          </div>
          <div className="border-t border-white/10 pt-4">
            <p className="text-sm text-parchment">{session?.name ?? "—"}</p>
            <p className="font-numeric mt-1 text-[11px] text-parchment/55">{session?.email ?? "—"}</p>
            {session?.alsoTeacher ? (
              <Link
                to={session.role === "owner" ? "/dashboard/owner" : "/principal"}
                className="mt-3 flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-sm text-parchment hover:bg-white/10"
              >
                Back to {session.role === "owner" ? "Owner" : "Principal"} view
              </Link>
            ) : null}
            <LogoutButton
              redirectPath="/login"
              className="mt-3 text-parchment/70 hover:bg-white/10 hover:text-parchment"
            />
          </div>
          <PoweredByFooter branding={branding} />
        </div>
      </aside>

      <main className="lg:pl-[264px]">
        <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 lg:py-12">
          <div className="sp-enter">
            <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-muted">
              <span>{school?.name ?? "—"}</span>
            </div>
            <Outlet />
          </div>
        </div>
      </main>
    </BrandingScope>
    </RoleGuard>
    <Toaster />
    </>
  );
}
