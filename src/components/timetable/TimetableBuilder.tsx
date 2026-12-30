import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, Sparkles, Trash2, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  clearTimetableServer,
  generateTimetableServer,
  getClassTimetableServer,
  setSlotServer,
  type Period,
  type TimetableSetup,
  type TimetableView,
} from "@/lib/timetable.server";
import { DAYS } from "@/lib/timetable-shared";
import { TimetableTable } from "./TimetableTable";

export function TimetableBuilder({ setup, onChanged }: { setup: TimetableSetup; onChanged: () => void }) {
  const [classId, setClassId] = useState(setup.classes[0]?.id ?? "");
  const [periods, setPeriods] = useState<Period[]>(setup.periods);
  const [view, setView] = useState<TimetableView | null>(null);
  const [busy, setBusy] = useState<"all" | "one" | "clear" | null>(null);
  const [report, setReport] = useState<{ placed: number; total: number; unplaced: { className: string; subject: string; missing: number }[] } | null>(null);
  const [edit, setEdit] = useState<{ day: number; period: Period } | null>(null);

  const load = useCallback(async () => {
    if (!classId) return;
    const r = await getClassTimetableServer({ data: { classId } }).catch(() => null);
    if (r && r.ok) {
      setPeriods(r.periods);
      setView(r.view);
    }
  }, [classId]);

  useEffect(() => {
    void load();
  }, [load, setup.slotCount]);

  const subjectsOfClass = setup.classSubjects
    .filter((c) => c.classId === classId)
    .map((c) => ({ ...c, name: setup.subjects.find((s) => s.id === c.subjectId)?.name ?? "Subject", teacher: setup.teachers.find((t) => t.id === c.teacherId)?.name ?? null }));

  async function generate(only: boolean) {
    setBusy(only ? "one" : "all");
    const r = await generateTimetableServer({ data: { classIds: only ? [classId] : undefined } }).catch(() => null);
    setBusy(null);
    if (!r || !r.ok) return toast.error(r && !r.ok ? r.error : "Could not build the timetable.");
    setReport({ placed: r.placed, total: r.total, unplaced: r.unplaced });
    if (r.unplaced.length === 0) toast.success("Timetable ready. No clashes.");
    else toast.warning("Built, but a few periods did not fit. See below.");
    onChanged();
    void load();
  }

  async function clear() {
    if (!confirm("Clear this class's timetable?")) return;
    setBusy("clear");
    await clearTimetableServer({ data: { classId } }).catch(() => null);
    setBusy(null);
    onChanged();
    void load();
  }

  async function choose(subjectId: string | null, force = false) {
    if (!edit) return;
    const r = await setSlotServer({ data: { classId, day: edit.day, periodId: edit.period.id, subjectId, force } }).catch(() => null);
    if (!r) return toast.error("Could not save.");
    if (!r.ok) {
      if (r.canForce && confirm(`${r.error} Use it anyway?`)) return choose(subjectId, true);
      return toast.error(r.error);
    }
    setEdit(null);
    onChanged();
    void load();
  }

  if (setup.periods.length === 0) return <p className="text-sm text-muted-foreground">Set up the school day first.</p>;
  if (setup.classSubjects.length === 0) return <p className="text-sm text-muted-foreground">Add subjects to your classes first.</p>;

  const cell = (day: number, pid: string) => {
    const s = view?.slots.find((x) => x.day === day && x.periodId === pid);
    return s ? { subjectName: s.subjectName, sub: s.teacherName, locked: s.locked } : null;
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => generate(false)} disabled={busy !== null}>
          {busy === "all" ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : <Sparkles className="mr-1.5 size-4" />}
          Build timetable for all classes
        </Button>
        <Button variant="outline" onClick={() => generate(true)} disabled={busy !== null || !classId}>
          {busy === "one" ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null} Rebuild this class only
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        No teacher is ever in two classes at once. Anything you change by hand is kept when you rebuild.
      </p>

      {report ? (
        <div className={`mt-4 rounded-xl border p-3 text-sm ${report.unplaced.length ? "border-gold/40 bg-gold/10" : "border-emerald/30 bg-emerald-soft"}`}>
          <p className="font-medium">{report.placed} of {report.total} periods placed.</p>
          {report.unplaced.length ? (
            <>
              <ul className="mt-1 list-disc pl-5 text-xs">
                {report.unplaced.map((u, i) => (
                  <li key={i}>{u.className}: {u.subject} is short by {u.missing} period{u.missing === 1 ? "" : "s"}</li>
                ))}
              </ul>
              <p className="mt-1 text-xs text-muted-foreground">Usually one teacher has too many lessons, or marked too many times off. Give that subject another teacher or fewer periods, then rebuild.</p>
            </>
          ) : null}
        </div>
      ) : null}

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <select value={classId} onChange={(e) => setClassId(e.target.value)} className="h-10 rounded-lg border border-hairline bg-background px-3 text-sm">
          {setup.classes.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <Button variant="ghost" size="sm" onClick={clear} disabled={busy !== null}>
          <Trash2 className="mr-1 size-4" /> Clear this class
        </Button>
      </div>

      <div className="mt-3">
        <TimetableTable periods={periods} cellFor={cell} onCellClick={(day, period) => setEdit({ day, period })} />
        <p className="mt-2 text-xs text-muted-foreground">Tap any lesson box to change it.</p>
      </div>

      {edit ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy/50 p-3 sm:items-center" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-2xl bg-card p-5 shadow-xl">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-display text-lg font-semibold">{DAYS.find((d) => d.n === edit.day)?.long}</p>
                <p className="text-xs text-muted-foreground">{edit.period.label}</p>
              </div>
              <button aria-label="Close" onClick={() => setEdit(null)} className="rounded-lg p-1.5 hover:bg-secondary"><X className="size-4" /></button>
            </div>
            <ul className="mt-4 max-h-72 space-y-1.5 overflow-y-auto">
              {subjectsOfClass.map((s) => (
                <li key={s.subjectId}>
                  <button onClick={() => choose(s.subjectId)} className="flex w-full items-center justify-between rounded-xl border border-hairline px-3 py-2.5 text-left text-sm hover:border-gold">
                    <span className="font-medium">{s.name}</span>
                    <span className="text-xs text-muted-foreground">{s.teacher ?? "No teacher"}</span>
                  </button>
                </li>
              ))}
            </ul>
            <Button variant="outline" className="mt-3 w-full" onClick={() => choose(null)}>Leave empty</Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
