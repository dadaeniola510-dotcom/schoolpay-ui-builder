import { createFileRoute } from "@tanstack/react-router";
import { CalendarClock, ClipboardList } from "lucide-react";

import { EmptyState, PageHeader } from "@/components/student/StudentShell";
import { assignments, type Assignment } from "@/data/student-mock";

export const Route = createFileRoute("/student/assignments")({
  head: () => ({
    meta: [
      { title: "Assignments — SchoolPay Lite" },
      {
        name: "description",
        content: "Every piece of homework across your subjects, ordered by due date.",
      },
      { property: "og:title", content: "Assignments — SchoolPay Lite" },
      {
        property: "og:description",
        content: "Every piece of homework across your subjects, ordered by due date.",
      },
    ],
  }),
  component: AssignmentsPage,
});

const statusStyles: Record<Assignment["status"], string> = {
  "Not started": "bg-parchment text-slate",
  "In progress": "bg-brass-gold/15 text-brass-gold",
  Submitted: "bg-deep-emerald/12 text-deep-emerald",
};

function formatDue(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function daysAway(iso: string) {
  const diff = Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);
  if (diff < 0) return "Overdue";
  if (diff === 0) return "Due today";
  if (diff === 1) return "Tomorrow";
  return `${diff} days left`;
}

function AssignmentsPage() {
  const sorted = [...assignments].sort((a, b) => a.due.localeCompare(b.due));

  return (
    <>
      <PageHeader
        title="Assignments"
        subtitle="Homework from all your subjects, with the closest deadline first."
      />

      {sorted.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="Nothing set yet"
          body="When your teachers post homework it will appear here with its due date."
        />
      ) : (
        <ul className="space-y-4">
          {sorted.map((a) => (
            <li key={a.id} className="surface-card p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-ink-navy px-2.5 py-0.5 text-xs text-parchment">
                      {a.subject}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs ${statusStyles[a.status]}`}
                    >
                      {a.status}
                    </span>
                  </div>
                  <h2 className="mt-3 font-display text-xl text-ink-navy">{a.title}</h2>
                  <p className="mt-1.5 max-w-2xl text-sm text-slate">{a.description}</p>
                  <p className="mt-3 font-mono text-xs text-slate">
                    {a.id} · {a.teacher}
                  </p>
                </div>

                <div className="shrink-0 rounded-xl bg-parchment px-4 py-3 text-right">
                  <p className="flex items-center justify-end gap-1.5 text-[11px] tracking-[0.12em] text-slate uppercase">
                    <CalendarClock className="size-3.5" /> Due
                  </p>
                  <p className="mt-1 font-mono text-sm text-ink-navy">{formatDue(a.due)}</p>
                  <p className="text-xs text-deep-emerald">{daysAway(a.due)}</p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
