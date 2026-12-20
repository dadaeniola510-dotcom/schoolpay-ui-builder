import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

import { getCampusesOverviewServer, type CampusesOverview } from "@/lib/leadership.server";

const pct = (n: number | null) => (n === null ? "—" : `${n}%`);

/** Campus-by-campus view for the owner or School Manager. */
export function CampusesOverviewPanel() {
  const [data, setData] = useState<CampusesOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void getCampusesOverviewServer().then((r) => (r.ok ? setData(r.overview) : setError(r.error)));
  }, []);

  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!data) return <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />;

  const tiles = [
    ["Pupils", data.totals.pupils],
    ["New pupils (30 days)", data.totals.newPupils30d],
    ["Classes", data.totals.classes],
    ["Teachers", data.totals.teachers],
  ] as const;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map(([l, v]) => (
          <div key={l} className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">{l}</p>
            <p className="mt-1 font-display text-2xl font-semibold">{v}</p>
          </div>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th className="px-4 py-3">Campus</th>
              <th className="px-4 py-3">Led by</th>
              <th className="px-4 py-3 text-right">Pupils</th>
              <th className="px-4 py-3 text-right">New (30d)</th>
              <th className="px-4 py-3 text-right">Attendance (30d)</th>
              {data.feesVisible ? <th className="px-4 py-3 text-right">Fees collected</th> : null}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r) => (
              <tr key={r.campusId} className="border-b border-border/60 last:border-0">
                <td className="px-4 py-3 font-medium">{r.name}{r.isMain ? <span className="ml-2 text-xs text-muted-foreground">main</span> : null}</td>
                <td className="px-4 py-3">{r.principal ? (
                    <>
                      {r.principal}
                      {r.section === "primary" ? <span className="ml-2 text-xs text-muted-foreground">Head Teacher, runs this section</span> : null}
                    </>
                  ) : (
                    <span className="text-amber-700">{r.section === "primary" ? "No Head Teacher: you look after this section" : "No principal yet"}</span>
                  )}</td>
                <td className="px-4 py-3 text-right">{r.pupils}</td>
                <td className="px-4 py-3 text-right">{r.newPupils30d}</td>
                <td className="px-4 py-3 text-right">{pct(r.attendanceRate)}</td>
                {data.feesVisible ? <td className="px-4 py-3 text-right">{pct(r.feeCollectedPct)}</td> : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">Attendance and fees are for the last 30 days and the current term. A dash means no data yet.</p>
    </div>
  );
}
