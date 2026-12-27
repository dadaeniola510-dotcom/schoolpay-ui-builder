import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { CalendarClock, ClipboardList } from "lucide-react";

import { EmptyState, PageHeader } from "@/components/student/StudentShell";
import { useAuth } from "@/lib/auth-context";
import { useStudent } from "@/components/student/context";
import { useHomework } from "@/lib/supabase-data";
import { SubmitPanel } from "@/components/homework/SubmitPanel";
import { getMySubmissionsServer, type MySubmission } from "@/lib/homework-submissions.server";
import { HomeworkDetails } from "@/components/homework/HomeworkDetails";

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

function formatDue(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function daysAway(iso: string | null) {
  if (!iso) return "";
  const diff = Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000);
  if (diff < 0) return "Overdue";
  if (diff === 0) return "Due today";
  if (diff === 1) return "Tomorrow";
  return `${diff} days left`;
}

function AssignmentsPage() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: homework, loading } = useHomework(schoolId, true);

  const { pupil } = useStudent();
  const [mine, setMine] = useState<Map<string, MySubmission>>(new Map());
  const loadMine = useCallback(async () => {
    const r = await getMySubmissionsServer({ data: {} });
    if (r.ok) setMine(new Map(r.items.map((i) => [i.homeworkId, i])));
  }, []);
  useEffect(() => {
    loadMine();
  }, [loadMine]);
  // Only this pupil's class (or whole-school) homework.
  const sorted = [...(homework ?? [])]
    .filter((h) => !h.class_id || h.class_id === pupil?.class_id)
    .sort((a, b) =>
    (a.due_on ?? "").localeCompare(b.due_on ?? ""),
  );

  return (
    <>
      <PageHeader
        title="Assignments"
        subtitle="Homework from all your subjects, with the closest deadline first."
      />

      {loading ? (
        <p className="text-sm text-slate">Loading assignments…</p>
      ) : sorted.length === 0 ? (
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
                  <h2 className="mt-1 font-display text-xl text-ink-navy">{a.title}</h2>
                  {a.body ? (
                    <p className="mt-1.5 max-w-2xl text-sm text-slate">{a.body}</p>
                  ) : null}
                </div>

                <div className="shrink-0 rounded-xl bg-parchment px-4 py-3 text-right">
                  <p className="flex items-center justify-end gap-1.5 text-[11px] tracking-[0.12em] text-slate uppercase">
                    <CalendarClock className="size-3.5" /> Due
                  </p>
                  <p className="mt-1 font-mono text-sm text-ink-navy">{formatDue(a.due_on)}</p>
                  <p className="text-xs text-deep-emerald">{daysAway(a.due_on)}</p>
                </div>
              </div>
              <HomeworkDetails h={a} />
              <SubmitPanel key={a.id + (mine.get(a.id)?.submittedAt ?? "")} homeworkId={a.id} mine={mine.get(a.id) ?? null} onDone={loadMine} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
