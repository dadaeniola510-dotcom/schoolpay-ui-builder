import { useState } from "react";
import { toast } from "sonner";
import { Loader2, Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { KIND_LABEL, presetBell, type BellRow, type PeriodKind } from "@/lib/timetable-shared";
import { saveBellScheduleServer, type Period } from "@/lib/timetable.server";

const KINDS = Object.keys(KIND_LABEL) as PeriodKind[];

export function BellScheduleEditor({ periods, hasTimetable, onSaved }: { periods: Period[]; hasTimetable: boolean; onSaved: () => void }) {
  const [rows, setRows] = useState<BellRow[]>(
    periods.map((p) => ({ label: p.label, kind: p.kind, startsAt: p.startsAt, endsAt: p.endsAt })),
  );
  const [busy, setBusy] = useState(false);

  const set = (i: number, patch: Partial<BellRow>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  async function save() {
    let confirmReset = false;
    if (hasTimetable) {
      if (!confirm("Changing the school day clears the current timetable so it can be built again. Continue?")) return;
      confirmReset = true;
    }
    setBusy(true);
    const sorted = [...rows].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    const r = await saveBellScheduleServer({ data: { periods: sorted, confirmReset } }).catch(() => null);
    setBusy(false);
    if (!r || !r.ok) return toast.error(r && !r.ok ? r.error : "Could not save.");
    toast.success("School day saved");
    onSaved();
  }

  const lessons = rows.filter((r) => r.kind === "lesson").length;

  return (
    <div>
      <p className="text-sm text-muted-foreground">
        Set your school day once. Every school is different, so start from a preset and change anything: times, names, how many breaks.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => setRows(presetBell("15:00"))}>School closes at 3:00pm</Button>
        <Button variant="outline" size="sm" onClick={() => setRows(presetBell("14:00"))}>School closes at 2:00pm</Button>
      </div>

      <ul className="mt-4 space-y-2">
        {rows.map((r, i) => (
          <li key={i} className="grid grid-cols-2 items-center gap-2 rounded-xl border border-hairline bg-card p-3 sm:grid-cols-[1.2fr_1fr_auto_auto_auto]">
            <input
              value={r.label}
              onChange={(e) => set(i, { label: e.target.value })}
              aria-label="Name"
              className="col-span-2 h-9 rounded-lg border border-hairline bg-background px-2.5 text-sm sm:col-span-1"
            />
            <select
              value={r.kind}
              onChange={(e) => set(i, { kind: e.target.value as PeriodKind })}
              aria-label="Type"
              className="h-9 rounded-lg border border-hairline bg-background px-2 text-sm"
            >
              {KINDS.map((k) => (
                <option key={k} value={k}>{KIND_LABEL[k]}</option>
              ))}
            </select>
            <input type="time" value={r.startsAt} onChange={(e) => set(i, { startsAt: e.target.value })} aria-label="Starts" className="h-9 rounded-lg border border-hairline bg-background px-2 text-sm" />
            <input type="time" value={r.endsAt} onChange={(e) => set(i, { endsAt: e.target.value })} aria-label="Ends" className="h-9 rounded-lg border border-hairline bg-background px-2 text-sm" />
            <button type="button" aria-label="Remove" onClick={() => setRows((x) => x.filter((_, j) => j !== i))} className="justify-self-end rounded-lg p-2 text-muted-foreground hover:bg-secondary hover:text-destructive">
              <Trash2 className="size-4" />
            </button>
          </li>
        ))}
      </ul>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            const last = rows[rows.length - 1];
            setRows((r) => [...r, { label: `Period ${lessons + 1}`, kind: "lesson", startsAt: last?.endsAt ?? "08:00", endsAt: last?.endsAt ?? "08:40" }]);
          }}
        >
          <Plus className="mr-1 size-4" /> Add a row
        </Button>
        <span className="text-xs text-muted-foreground">{lessons} lesson{lessons === 1 ? "" : "s"} a day, {lessons * 5} a week</span>
      </div>

      <Button className="mt-5" onClick={save} disabled={busy || rows.length === 0}>
        {busy ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null} Save school day
      </Button>
    </div>
  );
}
