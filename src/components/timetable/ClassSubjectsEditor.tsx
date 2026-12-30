import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { saveClassSubjectsServer, type TimetableSetup } from "@/lib/timetable.server";

type Row = { on: boolean; teacherId: string; per: number; max: number };

export function ClassSubjectsEditor({ setup, onSaved }: { setup: TimetableSetup; onSaved: () => void }) {
  const [classId, setClassId] = useState(setup.classes[0]?.id ?? "");
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [copyTo, setCopyTo] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const lessonsPerWeek = setup.periods.filter((p) => p.kind === "lesson").length * 5;

  useEffect(() => {
    const next: Record<string, Row> = {};
    for (const s of setup.subjects) {
      const cs = setup.classSubjects.find((c) => c.classId === classId && c.subjectId === s.id);
      next[s.id] = cs
        ? { on: true, teacherId: cs.teacherId ?? "", per: cs.periodsPerWeek, max: cs.maxPerDay }
        : { on: false, teacherId: "", per: 3, max: 1 };
    }
    setRows(next);
    setCopyTo([]);
  }, [classId, setup]);

  const total = useMemo(() => Object.values(rows).filter((r) => r.on).reduce((s, r) => s + r.per, 0), [rows]);
  const set = (id: string, patch: Partial<Row>) => setRows((r) => ({ ...r, [id]: { ...r[id]!, ...patch } }));

  async function save() {
    setBusy(true);
    const r = await saveClassSubjectsServer({
      data: {
        classId,
        copyToClassIds: copyTo,
        rows: Object.entries(rows)
          .filter(([, v]) => v.on)
          .map(([subjectId, v]) => ({ subjectId, teacherId: v.teacherId || null, periodsPerWeek: v.per, maxPerDay: v.max })),
      },
    }).catch(() => null);
    setBusy(false);
    if (!r || !r.ok) return toast.error(r && !r.ok ? r.error : "Could not save.");
    toast.success(copyTo.length ? `Saved for ${copyTo.length + 1} classes` : "Saved");
    onSaved();
  }

  if (setup.classes.length === 0) return <p className="text-sm text-muted-foreground">Add your classes first.</p>;
  if (setup.subjects.length === 0) return <p className="text-sm text-muted-foreground">Add your subjects first (Subjects in the menu), then come back.</p>;

  return (
    <div>
      <label className="text-xs text-muted-foreground">Class</label>
      <select value={classId} onChange={(e) => setClassId(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-hairline bg-background px-3 text-sm sm:w-72">
        {setup.classes.map((c) => (
          <option key={c.id} value={c.id}>{c.name}</option>
        ))}
      </select>

      <ul className="mt-4 divide-y divide-border/70 rounded-xl border border-hairline">
        {setup.subjects.map((s) => {
          const r = rows[s.id];
          if (!r) return null;
          return (
            <li key={s.id} className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 p-3 sm:grid-cols-[auto_1fr_1.2fr_5rem_5rem]">
              <input type="checkbox" checked={r.on} onChange={(e) => set(s.id, { on: e.target.checked })} aria-label={`${s.name} is taught`} className="size-4" />
              <span className="text-sm font-medium">{s.name}</span>
              {r.on ? (
                <>
                  <select value={r.teacherId} onChange={(e) => set(s.id, { teacherId: e.target.value })} aria-label="Teacher" className="col-span-2 h-9 rounded-lg border border-hairline bg-background px-2 text-sm sm:col-span-1">
                    <option value="">No teacher yet</option>
                    {setup.teachers.map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                  <label className="text-xs text-muted-foreground">
                    Per week
                    <input type="number" min={1} max={15} value={r.per} onChange={(e) => set(s.id, { per: Math.max(1, Math.min(15, Number(e.target.value) || 1)) })} className="mt-0.5 h-9 w-full rounded-lg border border-hairline bg-background px-2 text-sm text-foreground" />
                  </label>
                  <label className="text-xs text-muted-foreground">
                    Max a day
                    <select value={r.max} onChange={(e) => set(s.id, { max: Number(e.target.value) })} className="mt-0.5 h-9 w-full rounded-lg border border-hairline bg-background px-2 text-sm text-foreground">
                      <option value={1}>1</option>
                      <option value={2}>2 (double)</option>
                    </select>
                  </label>
                </>
              ) : null}
            </li>
          );
        })}
      </ul>

      <p className={`mt-3 text-sm ${total > lessonsPerWeek ? "font-medium text-destructive" : "text-muted-foreground"}`}>
        {total} periods a week chosen. This school day has {lessonsPerWeek} lesson slots a week.
      </p>

      {setup.classes.length > 1 ? (
        <details className="mt-4 rounded-xl border border-hairline p-3 text-sm">
          <summary className="cursor-pointer font-medium">Use the same subjects for other classes</summary>
          <div className="mt-2 grid gap-1.5 sm:grid-cols-3">
            {setup.classes.filter((c) => c.id !== classId).map((c) => (
              <label key={c.id} className="flex items-center gap-2 text-xs">
                <input type="checkbox" checked={copyTo.includes(c.id)} onChange={(e) => setCopyTo((x) => (e.target.checked ? [...x, c.id] : x.filter((y) => y !== c.id)))} />
                {c.name}
              </label>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">This replaces those classes' subject lists with this one, teachers included.</p>
        </details>
      ) : null}

      <Button className="mt-5" onClick={save} disabled={busy || total > lessonsPerWeek || total === 0}>
        {busy ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null} Save this class
      </Button>
    </div>
  );
}
