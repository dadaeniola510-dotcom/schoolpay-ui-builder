import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  FileText,
  GraduationCap,
  Menu,
  NotebookPen,
  Settings,
  Trophy,
  Users,
  X,
} from "lucide-react";

import { VerifiedBadge } from "@/components/VerifiedBadgeTeacher";
import { Switch } from "@/components/ui/switch";
import { teacher, useMockFlags, setMockFlags } from "@/lib/teacher-mock";
import { RoleGuard } from "@/components/dashboard/RoleGuard";
import { useApp } from "@/lib/app-state";
import { useAuth } from "@/lib/auth-context";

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
  { to: "/teacher/pupils", label: "Pupils", icon: Users },
  { to: "/teacher/attendance", label: "Attendance", icon: ClipboardCheck, classTeacher: true },
  { to: "/teacher/scores", label: "Scores & Report Cards", icon: GraduationCap },
  { to: "/teacher/homework", label: "Homework Assignments", icon: NotebookPen },
  { to: "/teacher/house-points", label: "House Points", icon: Trophy, house: true },
  { to: "/teacher/calendar", label: "School Calendar", icon: CalendarDays },
  { to: "/teacher/notes", label: "Notes", icon: FileText },
  { to: "/teacher/settings", label: "Account Settings", icon: Settings },
] as const;

function TeacherLayout() {
  const { session, currentSchool } = useApp();
  const school = currentSchool();
  const flags = useMockFlags();
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  // House-system enabled flag lives in shared school-state (set by the
  // Principal). Keep the teacher mock store in sync so teacher pages that read
  // useMockFlags() reflect the real setting.
  useEffect(() => {
    setMockFlags({ houseSystemEnabled: school?.houseSystemEnabled ?? false });
  }, [school?.houseSystemEnabled]);

  const items = nav.filter((item) => {
    if ("classTeacher" in item && item.classTeacher && !flags.isClassTeacher) return false;
    if ("house" in item && item.house && !flags.houseSystemEnabled) return false;
    return true;
  });

  const isActive = (to: string, exact?: boolean) =>
    exact ? pathname === to || pathname === `${to}/` : pathname.startsWith(to);

  return (
    <RoleGuard allowed={["teacher"]} loginPath="/login">
    <div className="min-h-screen bg-parchment">
      {/* Mobile top bar */}
      <div className="flex items-center justify-between border-b border-hairline bg-ink-navy px-4 py-3 lg:hidden">
        <span className="flex items-center gap-2">
          <VerifiedBadge size={22} />
          <span className="font-display text-base text-parchment">SchoolPay Lite</span>
        </span>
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
        <div className="flex items-center gap-3 px-6 py-7">
          <VerifiedBadge size={30} />
          <div>
            <p className="font-display text-lg leading-none text-parchment">SchoolPay</p>
            <p className="font-numeric mt-1 text-[10px] uppercase tracking-[0.18em] text-brass">
              Lite · Teacher
            </p>
          </div>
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
          <p className="font-numeric text-[10px] uppercase tracking-[0.16em] text-brass">
            Mock role controls
          </p>
          <label className="flex items-center justify-between gap-3 text-xs text-parchment/75">
            <span>Class Teacher</span>
            <Switch
              checked={flags.isClassTeacher}
              onCheckedChange={(v) => setMockFlags({ isClassTeacher: v })}
              className="data-[state=checked]:bg-brass data-[state=unchecked]:bg-white/20"
            />
          </label>
          <div className="flex items-center justify-between gap-3 text-xs text-parchment/75">
            <span>House System</span>
            <span className={`font-medium ${flags.houseSystemEnabled ? "text-brass" : "text-parchment/50"}`}>
              {flags.houseSystemEnabled ? "Enabled" : "Disabled"}
            </span>
          </div>
          <div className="border-t border-white/10 pt-4">
            <p className="text-sm text-parchment">{session?.name ?? teacher.name}</p>
            <p className="font-numeric mt-1 text-[11px] text-parchment/55">{session?.staffId ?? teacher.staffId}</p>
          </div>
        </div>
      </aside>

      <main className="lg:pl-[264px]">
        <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 lg:py-12">
          <div className="sp-enter">
            <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-muted">
              <span>{school?.name ?? teacher.school}</span>
              <span className="text-hairline">/</span>
              <span className="font-numeric">{teacher.term}</span>
            </div>
            <Outlet />
          </div>
        </div>
      </main>
    </div>
    </RoleGuard>
  );
}
