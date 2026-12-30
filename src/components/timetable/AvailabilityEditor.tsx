import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DAYS, niceTime } from "@/lib/timetable-shared";
import { saveTeacherUnavailableServer, type TimetableSetup } from "@/lib/timetable.server";
import { cn } from "@/lib/utils";

export function AvailabilityEditor({ setup, onSaved }: { setup: TimetableSetup; onSaved: () => void }) {
  const [teacherId, setTeacherId] = useState(setup.teachers[0]?.id ?? "");
  const [off, setOff] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const lessons = setup.periods.filter((p) => p.kind === "lesson");

  useEffect(() => {
    setOff(new Set(setup.unavailable.filter((u) => u.teacherId === teacherId).map((u) => `${u.day}|${u.periodId}`)));
  }, [teacherId, setup]);

  const toggle = (k: string) => setOff((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; });

  async function save() {
    setBusy(true);
    const cells = [...off].map((k) => { const [d, p] = k.split("|"); return { day: Number(d), periodId: p! }; });
    const r = await saveTeacherUnavailableServer({ data: { teacherId, cells } }).catch(() => null);
    setBusy(false);
    if (!r || !r.ok) return toast.error(r && !r.ok ? r.error : "Could not save.");
    toast.success("Saved");
    onSaved();
  }

  if (setup.teachers.length === 0) return <p className="text-sm text-muted-foreground">Add your teachers first.</p>;
  if (lessons.length === 0) return <p className="text-sm text-muted-foreground">Set up the school day first.</p>;

  return (
    <div>
      <p className="text-sm text-muted-foreground">Optional. Tap the times a teacher can NOT teach (for example a part-time teacher). The timetable will avoid them.</p>
      <select value={teacherId} onChange={(e) => setTeacherId(e.target.value)} className="mt-3 h-10 w-full rounded-lg border border-hairline bg-background px-3 text-sm sm:w-72">
        {setup.teachers.map((t) => (
          <option key={t.id} value={t.id}>{t.name}</option>
        ))}
      </select>
      <div className="mt-4 overflow-x-auto">
        <table className="min-w-[420px] border-separate border-spacing-1 text-xs">
          <thead>
            <tr>
              <th />
              {DAYS.map((d) => <th key={d.n} className="p-1.5 font-medium">{d.short}</th>)}
            </tr>
          </thead>
          <tbody>
            {lessons.map((p) => (
              <tr key={p.id}>
                <td className="whitespace-nowrap pr-2 text-muted-foreground">{p.label} <span className="text-[10px]">{niceTime(p.startsAt)}</span></td>
                {DAYS.map((d) => {
                  const k = `${d.n}|${p.id}`;
                  const isOff = off.has(k);
                  return (
                    <td key={d.n}>
                      <button
                        type="button"
                        onClick={() => toggle(k)}
                        aria-pressed={isOff}
                        aria-label={`${d.long} ${p.label}: ${isOff ? "not available" : "available"}`}
                        className={cn("h-9 w-full min-w-12 rounded-lg border text-[11px] transition", isOff ? "border-destructive/40 bg-destructive/10 text-destructive" : "border-hairline bg-card text-muted-foreground")}
                      >
                        {isOff ? "Off" : "✓"}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Button className="mt-4" onClick={save} disabled={busy}>
        {busy ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null} Save
      </Button>
    </div>
  );
}
