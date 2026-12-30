import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

import { niceDate, niceTime } from "@/lib/timetable-shared";
import {
  getMyChildrenTimetablesServer,
  getMyExamTimetableServer,
  getMyTeachingTimetableServer,
  type ExamEntry,
  type Period,
  type TimetableView,
} from "@/lib/timetable.server";
import { TimetableTable } from "./TimetableTable";

function useLoad<T>(fn: () => Promise<T>) {
  const [v, setV] = useState<T | null>(null);
  useEffect(() => {
    let off = false;
    fn().then((r) => !off && setV(r)).catch(() => !off && setV(null));
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return v;
}

const Loading = () => <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading…</p>;
const Empty = ({ children }: { children: string }) => <p className="rounded-xl border border-dashed border-hairline p-8 text-center text-sm text-muted-foreground">{children}</p>;

export function TeacherClassTimetable() {
  const r = useLoad(() => getMyTeachingTimetableServer({ data: {} }));
  if (!r) return <Loading />;
  if (!r.ok) return <Empty>{r.error}</Empty>;
  if (r.cells.length === 0) return <Empty>No lessons have been given to you yet. The principal builds the timetable.</Empty>;
  const cellFor = (day: number, pid: string) => {
    const c = r.cells.find((x) => x.day === day && x.periodId === pid);
    return c ? { subjectName: c.className, sub: c.subjectName } : null;
  };
  return <TimetableTable periods={r.periods} cellFor={cellFor} />;
}

function ViewGrid({ periods, view }: { periods: Period[]; view: TimetableView }) {
  const cellFor = (day: number, pid: string) => {
    const s = view.slots.find((x) => x.day === day && x.periodId === pid);
    return s ? { subjectName: s.subjectName, sub: s.teacherName } : null;
  };
  return (
    <section>
      <h3 className="mb-2 font-display text-lg font-semibold">{view.className}</h3>
      <TimetableTable periods={periods} cellFor={cellFor} />
    </section>
  );
}

/** Parent (all children's classes) or student (own class). */
export function FamilyClassTimetable() {
  const r = useLoad(() => getMyChildrenTimetablesServer({ data: {} }));
  if (!r) return <Loading />;
  if (!r.ok) return <Empty>{r.error}</Empty>;
  if (r.views.length === 0 || r.views.every((v) => v.slots.length === 0)) return <Empty>The class timetable has not been published yet.</Empty>;
  return <div className="space-y-8">{r.views.map((v) => <ViewGrid key={v.classId} periods={r.periods} view={v} />)}</div>;
}

export function MyExamTimetable() {
  const r = useLoad(() => getMyExamTimetableServer({ data: {} }));
  if (!r) return <Loading />;
  if (!r.ok) return <Empty>{r.error}</Empty>;
  if (r.items.length === 0 || r.items.every((i) => i.entries.length === 0)) return <Empty>No exam timetable has been published yet.</Empty>;
  return (
    <div className="space-y-8">
      {r.items.map((t) => {
        const byDate = new Map<string, ExamEntry[]>();
        for (const e of t.entries) byDate.set(e.date, [...(byDate.get(e.date) ?? []), e]);
        return (
          <section key={t.title}>
            <h3 className="font-display text-lg font-semibold">{t.title}</h3>
            <div className="mt-3 space-y-3">
              {[...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, list]) => (
                <div key={date}>
                  <p className="text-sm font-semibold">{niceDate(date)}</p>
                  <ul className="mt-1 divide-y divide-border/70 rounded-xl border border-hairline bg-card">
                    {list.sort((a, b) => a.startsAt.localeCompare(b.startsAt)).map((e) => (
                      <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                        <span><strong>{e.subjectName}</strong> <span className="text-muted-foreground">· {e.className}</span></span>
                        <span className="text-xs text-muted-foreground">{niceTime(e.startsAt)} – {niceTime(e.endsAt)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
