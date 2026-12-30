import { DAYS, niceTime } from "@/lib/timetable-shared";
import type { Period } from "@/lib/timetable.server";
import { cn } from "@/lib/utils";

export type Cell = { subjectName: string; sub?: string | null; locked?: boolean };

/** One weekly grid: rows = the school day (breaks shaded), columns = Monday to Friday. */
export function TimetableTable({
  periods,
  cellFor,
  onCellClick,
}: {
  periods: Period[];
  cellFor: (day: number, periodId: string) => Cell | null;
  onCellClick?: (day: number, period: Period) => void;
}) {
  if (periods.length === 0) {
    return <p className="rounded-xl border border-dashed border-hairline p-6 text-center text-sm text-muted-foreground">The school day has not been set up yet.</p>;
  }
  return (
    <div className="-mx-1 overflow-x-auto px-1">
      <table className="w-full min-w-[640px] border-separate border-spacing-1 text-xs">
        <thead>
          <tr>
            <th className="w-24 p-2 text-left font-medium text-muted-foreground">Time</th>
            {DAYS.map((d) => (
              <th key={d.n} className="p-2 text-center font-medium">{d.short}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {periods.map((p) => {
            const lesson = p.kind === "lesson";
            return (
              <tr key={p.id}>
                <td className="p-2 align-middle">
                  <span className="block font-medium">{p.label}</span>
                  <span className="text-[11px] text-muted-foreground">{niceTime(p.startsAt)} – {niceTime(p.endsAt)}</span>
                </td>
                {lesson ? (
                  DAYS.map((d) => {
                    const c = cellFor(d.n, p.id);
                    const clickable = !!onCellClick;
                    return (
                      <td key={d.n} className="p-0">
                        <button
                          type="button"
                          disabled={!clickable}
                          onClick={() => onCellClick?.(d.n, p)}
                          className={cn(
                            "h-14 w-full rounded-lg border px-1.5 text-center leading-tight transition",
                            c ? "border-gold/40 bg-gold-soft/50" : "border-dashed border-hairline bg-card text-muted-foreground",
                            clickable && "hover:border-gold hover:shadow-sm",
                          )}
                        >
                          {c ? (
                            <>
                              <span className="block truncate font-medium">{c.subjectName}</span>
                              {c.sub ? <span className="block truncate text-[10px] text-muted-foreground">{c.sub}</span> : null}
                            </>
                          ) : clickable ? (
                            "+"
                          ) : (
                            ""
                          )}
                        </button>
                      </td>
                    );
                  })
                ) : (
                  <td colSpan={DAYS.length} className="rounded-lg bg-secondary/70 p-2 text-center text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                    {p.label}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
