import { Link, createFileRoute } from "@tanstack/react-router";
import {
  ArrowUpRight,
  BookOpen,
  Bot,
  CalendarDays,
  Calculator,
  ClipboardList,
  FileQuestion,
  Trophy,
} from "lucide-react";

import { PageHeader } from "@/components/student/StudentShell";
import { TiltCard } from "@/components/TiltCardStudent";
import { VerifiedBadge } from "@/components/VerifiedBadgeStudent";
import { assignments, calendarEvents, houseLeaderboard, student } from "@/data/student-mock";

export const Route = createFileRoute("/student/")({
  head: () => ({
    meta: [
      { title: "Student Dashboard — SchoolPay Lite" },
      {
        name: "description",
        content:
          "Your class notes, assignments, past questions, study assistant and calculator in one place.",
      },
      { property: "og:title", content: "Student Dashboard — SchoolPay Lite" },
      {
        property: "og:description",
        content: "Notes, assignments, past questions and study tools for students.",
      },
    ],
  }),
  component: StudentHome,
});

const quickAccess = [
  {
    to: "/student/notes",
    label: "Notes",
    icon: BookOpen,
    body: "Class notes from your teachers, plus the shared library.",
  },
  {
    to: "/student/past-questions",
    label: "Past Questions",
    icon: FileQuestion,
    body: "Revise with real papers or take an interactive quiz.",
  },
  {
    to: "/student/assignments",
    label: "Assignments",
    icon: ClipboardList,
    body: "Everything due, ordered by the closest deadline.",
  },
  {
    to: "/student/calculator",
    label: "Calculator",
    icon: Calculator,
    body: "Scientific calculator with memory and trig functions.",
  },
  {
    to: "/student/ai-assistant",
    label: "AI Study Assistant",
    icon: Bot,
    body: "Ask a question and work through it step by step.",
  },
] as const;

function daysAway(iso: string) {
  const diff = Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);
  if (diff <= 0) return "Due today";
  if (diff === 1) return "Due tomorrow";
  return `Due in ${diff} days`;
}

function StudentHome() {
  const nextUp = [...assignments]
    .filter((a) => a.status !== "Submitted")
    .sort((a, b) => a.due.localeCompare(b.due))
    .slice(0, 3);

  const topHouse = houseLeaderboard[0]!;

  return (
    <>
      <PageHeader
        title={`Good morning, ${student.firstName}.`}
        subtitle={`${student.className} · ${student.school}`}
      />

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="surface-card lg:col-span-2 flex flex-col justify-between gap-6 p-6 sm:flex-row sm:items-center">
          <div>
            <p className="text-[11px] tracking-[0.14em] text-slate uppercase">Your student record</p>
            <p className="mt-2 font-mono text-lg tracking-tight text-ink-navy">
              {student.studentId}
            </p>
            <p className="mt-1 text-sm text-slate">
              Verified against your school's register for the 2026/2027 session.
            </p>
          </div>
          <div className="shrink-0" style={{ perspective: "700px" }}>
            <VerifiedBadge size={72} className="coin-spin" />
          </div>
        </div>

        <div className="surface-card p-6">
          <p className="text-[11px] tracking-[0.14em] text-slate uppercase">Next up</p>
          <ul className="mt-3 space-y-3">
            {nextUp.map((a) => (
              <li key={a.id} className="border-b border-hairline pb-3 last:border-0 last:pb-0">
                <p className="text-sm font-medium text-ink-navy">{a.title}</p>
                <p className="mt-0.5 text-xs text-slate">
                  {a.subject} · <span className="text-deep-emerald">{daysAway(a.due)}</span>
                </p>
              </li>
            ))}
          </ul>
          <Link
            to="/student/assignments"
            className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-brass-gold hover:underline"
          >
            See all assignments <ArrowUpRight className="size-3.5" />
          </Link>
        </div>
      </div>

      <h2 className="mt-10 mb-4 font-display text-2xl text-ink-navy">Quick access</h2>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {quickAccess.map(({ to, label, icon: Icon, body }) => (
          <TiltCard key={to}>
            <Link
              to={to}
              className="surface-card flex h-full flex-col gap-3 p-6 transition-shadow hover:shadow-lift"
            >
              <span className="grid size-11 place-items-center rounded-xl bg-ink-navy text-brass-gold">
                <Icon className="size-5" strokeWidth={1.8} />
              </span>
              <p className="font-display text-xl text-ink-navy">{label}</p>
              <p className="text-sm text-slate">{body}</p>
            </Link>
          </TiltCard>
        ))}

        <TiltCard>
          <div className="surface-card flex h-full flex-col gap-3 p-6">
            <span className="grid size-11 place-items-center rounded-xl bg-ink-navy text-brass-gold">
              <CalendarDays className="size-5" strokeWidth={1.8} />
            </span>
            <p className="font-display text-xl text-ink-navy">School Calendar</p>
            <ul className="mt-1 space-y-2">
              {calendarEvents.slice(0, 3).map((e) => (
                <li key={e.id} className="flex items-baseline gap-2 text-sm">
                  <span className="font-mono text-xs text-brass-gold">{e.date}</span>
                  <span className="text-slate">{e.title}</span>
                </li>
              ))}
            </ul>
          </div>
        </TiltCard>
      </div>

      {student.houseSystemEnabled && (
        <section className="mt-10">
          <h2 className="mb-4 font-display text-2xl text-ink-navy">House standings</h2>
          <div className="grid gap-5 lg:grid-cols-3">
            <div className="surface-card p-6">
              <p className="text-[11px] tracking-[0.14em] text-slate uppercase">Your house</p>
              <p className="mt-2 font-display text-2xl text-deep-emerald">{student.house}</p>
              <p className="mt-1 text-sm text-slate">
                Currently{" "}
                <span className="font-medium text-ink-navy">
                  {topHouse.house === student.house ? "leading" : "in the running"}
                </span>{" "}
                with{" "}
                <span className="font-mono">
                  {houseLeaderboard.find((h) => h.house === student.house)?.points.toLocaleString()}
                </span>{" "}
                points.
              </p>
              <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-parchment px-3 py-1 text-xs text-slate">
                <Trophy className="size-3.5 text-brass-gold" /> Inter-house sports heats, 04 Sep
              </span>
            </div>

            <div className="surface-card lg:col-span-2 p-6">
              <p className="text-[11px] tracking-[0.14em] text-slate uppercase">Leaderboard</p>
              <ul className="mt-3">
                {houseLeaderboard.map((h, i) => (
                  <li
                    key={h.house}
                    className="flex items-center gap-4 border-b border-hairline py-3 last:border-0"
                  >
                    <span className="font-mono text-sm text-slate">{i + 1}</span>
                    <span
                      className="size-2.5 rounded-full"
                      style={{ backgroundColor: h.colorVar }}
                    />
                    <span
                      className={
                        h.house === student.house
                          ? "flex-1 text-sm font-semibold text-ink-navy"
                          : "flex-1 text-sm text-ink-navy"
                      }
                    >
                      {h.house}
                    </span>
                    <span className="font-mono text-sm text-ink-navy">
                      {h.points.toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
