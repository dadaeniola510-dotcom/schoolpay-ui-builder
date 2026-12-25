import { Link, createFileRoute } from "@tanstack/react-router";
import {
  ArrowUpRight,
  BookOpen,
  Bot,
  CalendarDays,
  Calculator,
  ClipboardList,
  FileQuestion,
  Sparkles,
  Trophy,
} from "lucide-react";

import { PageHeader } from "@/components/student/StudentShell";
import { TiltCard } from "@/components/TiltCardStudent";
import { VerifiedBadge } from "@/components/VerifiedBadgeStudent";
import { useStudent } from "@/components/student/context";
import { useAuth } from "@/lib/auth-context";
import {
  useHomework,
  useSchoolHouses,
  useCalendarEvents,
} from "@/lib/supabase-data";

export const Route = createFileRoute("/student/")({
  head: () => ({
    meta: [
      { title: "Pupil Dashboard — SchoolPay Lite" },
      {
        name: "description",
        content:
          "Your class notes, assignments, past questions, study assistant and calculator in one place.",
      },
      { property: "og:title", content: "Pupil Dashboard — SchoolPay Lite" },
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

function StudentHome() {
  const { session } = useAuth();
  const { pupil, schoolName, className, house, loading, isLittle } = useStudent();
  const schoolId = session?.schoolId ?? null;

  const { data: homework } = useHomework(schoolId);
  const { data: houses } = useSchoolHouses(schoolId);
  const { data: calendarEvents } = useCalendarEvents(schoolId);

  const aiStarters: { label: string; prompt: string; mode?: string; research?: boolean }[] = [
    { label: "Ask AI", prompt: "" },
    { label: "Study with AI", prompt: "Help me study and understand today's lesson step by step." },
    { label: "Research a Topic", prompt: "Research the following topic with reliable sources and cite them: ", research: true },
    { label: "Explain My Homework", prompt: "Help me understand and work through my homework. I'll share the question.", mode: "Homework" },
  ] as const;

  const firstName = pupil?.first_name ?? "Pupil";
  const studentId = pupil?.admission_no ?? "—";
  const houseSystemEnabled = (houses ?? []).length > 0;

  const nextUp = (homework ?? [])
    .filter((h) => !h.class_id || h.class_id === pupil?.class_id)
    .filter((h) => h.due_on && new Date(h.due_on) >= new Date(Date.now() - 86400000))
    .sort((a, b) => (a.due_on ?? "").localeCompare(b.due_on ?? ""))
    .slice(0, 3);

  function daysAway(iso: string) {
    const diff = Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000);
    if (diff <= 0) return "Due today";
    if (diff === 1) return "Due tomorrow";
    return `Due in ${diff} days`;
  }

  function formatDate(iso: string) {
    return new Date(iso).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
    });
  }

  if (!loading && isLittle) return <LittleHome firstName={firstName} className={className} nextUp={nextUp} />;

  if (loading) {
    return (
      <>
        <PageHeader title={`${timeGreeting()}, ${firstName}.`} subtitle={className ?? schoolName ?? ""} />
        <p className="text-sm text-slate">Loading your dashboard…</p>
      </>
    );
  }

  const topHouse = (houses ?? [])[0];

  return (
    <>
      <PageHeader
        title={`${timeGreeting()}, ${firstName}.`}
        subtitle={`${className ?? "—"} · ${schoolName ?? "Your school"}`}
      />

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="surface-card lg:col-span-2 flex flex-col justify-between gap-6 p-6 sm:flex-row sm:items-center">
          <div>
            <p className="text-[11px] tracking-[0.14em] text-slate uppercase">Your student record</p>
            <p className="mt-2 font-mono text-lg tracking-tight text-ink-navy">
              {studentId}
            </p>
            <p className="mt-1 text-sm text-slate">
              {schoolName ?? "Your school"}
            </p>
          </div>
          <div className="shrink-0" style={{ perspective: "700px" }}>
            <VerifiedBadge size={72} className="coin-spin" />
          </div>
        </div>

        <div className="surface-card p-6">
          <p className="text-[11px] tracking-[0.14em] text-slate uppercase">Next up</p>
          {nextUp.length === 0 ? (
            <p className="mt-3 text-sm text-slate">No assignments due right now.</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {nextUp.map((a) => (
                <li key={a.id} className="border-b border-hairline pb-3 last:border-0 last:pb-0">
                  <p className="text-sm font-medium text-ink-navy">{a.title}</p>
                  <p className="mt-0.5 text-xs text-slate">
                    <span className="text-deep-emerald">{daysAway(a.due_on!)}</span>
                  </p>
                </li>
              ))}
            </ul>
          )}
          <Link
            to="/student/assignments"
            className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-brass-gold hover:underline"
          >
            See all assignments <ArrowUpRight className="size-3.5" />
          </Link>
        </div>
      </div>

      <h2 className="mt-10 mb-4 font-display text-2xl text-ink-navy">Quick access</h2>

      <div className="surface-card mb-6 overflow-hidden bg-gradient-to-br from-ink-navy to-ink-navy/90 p-6 text-parchment">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-xl">
            <div className="flex items-center gap-2.5">
              <span className="grid size-10 place-items-center rounded-xl bg-brass-gold text-ink-navy">
                <Bot className="size-5" strokeWidth={1.8} />
              </span>
              <p className="font-display text-2xl text-parchment">AI Study Assistant</p>
            </div>
            <p className="mt-2.5 text-sm text-parchment/70">
              Your personal AI tutor. Ask questions, solve problems, research topics and understand your lessons — tailored to your class and built for WAEC, NECO, JAMB and more.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {aiStarters.map((s) => (
              <Link
                key={s.label}
                to="/student/ai-assistant"
                onClick={() =>
                  sessionStorage.setItem(
                    "ai-assistant-starter",
                    JSON.stringify({ prompt: s.prompt, mode: s.mode ?? "", research: s.research ?? false }),
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-parchment/20 bg-parchment/5 px-3.5 py-2 text-sm font-medium text-parchment transition-colors hover:bg-parchment/15"
              >
                <Sparkles className="size-3.5 text-brass-gold" /> {s.label}
              </Link>
            ))}
          </div>
        </div>
      </div>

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
              {(calendarEvents ?? []).slice(0, 3).map((e) => (
                <li key={e.id} className="flex items-baseline gap-2 text-sm">
                  <span className="font-mono text-xs text-brass-gold">
                    {formatDate(e.starts_at)}
                  </span>
                  <span className="text-slate">{e.title}</span>
                </li>
              ))}
              {(calendarEvents ?? []).length === 0 && (
                <li className="text-sm text-slate">No upcoming events.</li>
              )}
            </ul>
          </div>
        </TiltCard>
      </div>

      {houseSystemEnabled && (
        <section className="mt-10">
          <h2 className="mb-4 font-display text-2xl text-ink-navy">House standings</h2>
          <div className="grid gap-5 lg:grid-cols-3">
            <div className="surface-card p-6">
              <p className="text-[11px] tracking-[0.14em] text-slate uppercase">Your house</p>
              <p className="mt-2 font-display text-2xl text-deep-emerald">
                {house?.name ?? "Not assigned"}
              </p>
              <p className="mt-1 text-sm text-slate">
                Currently{" "}
                <span className="font-medium text-ink-navy">
                  {topHouse?.id === house?.id ? "leading" : "in the running"}
                </span>{" "}
                with{" "}
                <span className="font-mono">
                  {house?.points.toLocaleString() ?? 0}
                </span>{" "}
                points.
              </p>
              {topHouse && (
                <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-parchment px-3 py-1 text-xs text-slate">
                  <Trophy className="size-3.5 text-brass-gold" /> {topHouse.name} is in the lead
                </span>
              )}
            </div>

            <div className="surface-card lg:col-span-2 p-6">
              <p className="text-[11px] tracking-[0.14em] text-slate uppercase">Leaderboard</p>
              <ul className="mt-3">
                {(houses ?? []).map((h, i) => (
                  <li
                    key={h.id}
                    className="flex items-center gap-4 border-b border-hairline py-3 last:border-0"
                  >
                    <span className="font-mono text-sm text-slate">{i + 1}</span>
                    <span
                      className="size-2.5 rounded-full"
                      style={{ backgroundColor: h.colour ?? "var(--slate)" }}
                    />
                    <span
                      className={
                        h.id === house?.id
                          ? "flex-1 text-sm font-semibold text-ink-navy"
                          : "flex-1 text-sm text-ink-navy"
                      }
                    >
                      {h.name}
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

/* A simple, friendly home for young pupils using a parent's phone. */
function LittleHome({
  firstName,
  className,
  nextUp,
}: {
  firstName: string;
  className: string | null;
  nextUp: { id: string; title?: string | null; due_on: string | null }[];
}) {
  const h = new Date().getHours();
  const hello = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  return (
    <div className="mx-auto max-w-xl">
      <div className="rounded-3xl bg-ink-navy px-6 py-8 text-parchment">
        <p className="text-sm text-parchment/70">{className ?? "Your class"}</p>
        <h1 className="mt-1 font-display text-3xl font-semibold">
          {hello}, {firstName}! 👋
        </h1>
        <p className="mt-2 text-sm text-parchment/70">What would you like to do today?</p>
      </div>

      <div className="mt-5 grid gap-4">
        <Link
          to="/student/assignments"
          className="flex items-center gap-4 rounded-3xl border border-hairline bg-pure-white p-6 shadow-sm transition active:scale-[0.99]"
        >
          <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-brass-gold/15 text-3xl">📚</span>
          <span>
            <span className="block text-xl font-semibold text-ink-navy">My Homework</span>
            <span className="block text-sm text-slate">{nextUp.length ? `${nextUp.length} to do` : "Nothing to do right now"}</span>
          </span>
        </Link>
        <Link
          to="/student/exams"
          className="flex items-center gap-4 rounded-3xl border border-hairline bg-pure-white p-6 shadow-sm transition active:scale-[0.99]"
        >
          <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-deep-emerald/10 text-3xl">✏️</span>
          <span>
            <span className="block text-xl font-semibold text-ink-navy">My Tests</span>
            <span className="block text-sm text-slate">Take a test your teacher set</span>
          </span>
        </Link>
        <div className="flex items-center gap-4 rounded-3xl border border-dashed border-hairline bg-parchment/60 p-6 opacity-70">
          <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-ink-navy/10 text-3xl">🤖</span>
          <span>
            <span className="block text-xl font-semibold text-ink-navy">Learning Helper</span>
            <span className="block text-sm text-slate">Coming soon</span>
          </span>
        </div>
      </div>

      {nextUp.length > 0 ? (
        <div className="mt-6">
          <p className="mb-2 text-sm font-medium text-ink-navy">Coming up</p>
          <ul className="space-y-2">
            {nextUp.map((a) => (
              <li key={a.id} className="rounded-2xl border border-hairline bg-pure-white px-4 py-3 text-sm text-ink-navy">
                {a.title ?? "Homework"}
                {a.due_on ? <span className="text-slate"> · due {new Date(a.due_on).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function timeGreeting(): string {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}
