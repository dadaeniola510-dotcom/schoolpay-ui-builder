import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useParent } from "@/components/parent/context";
import {
  EmptyState,
  Reveal,
  SectionHeading,
  StatusPill,
} from "@/components/parent/primitives";
import { getReportCardsServer, type ReportCardData } from "@/lib/report-card.server";
import { printReportCard } from "@/lib/report-card-print";

export const Route = createFileRoute("/parent/reports")({
  head: () => ({
    meta: [
      { title: "Report Cards — SchoolPay Lite Parent" },
      {
        name: "description",
        content: "Published WAEC-graded report cards with CA and exam breakdown, comments and attendance.",
      },
      { property: "og:title", content: "Report Cards — SchoolPay Lite Parent" },
      {
        property: "og:description",
        content: "Published WAEC-graded report cards with CA and exam breakdown, comments and attendance.",
      },
    ],
  }),
  component: ReportsPage,
});

function ReportsPage() {
  const { activeChild: child } = useParent();
  const [cards, setCards] = useState<ReportCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    setLoading(true);
    getReportCardsServer({ data: { pupilId: child.id } })
      .then((r) => {
        if (!live) return;
        if (r.ok) {
          setCards(r.cards);
          setError("");
        } else setError(r.error);
      })
      .catch(() => live && setError("Could not load report cards. Check your connection."))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [child.id]);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <SectionHeading
        title="Report cards"
        subtitle="Only results the school has published are shown here."
      />

      {loading ? (
        <p className="text-sm text-slate">Loading report cards…</p>
      ) : error ? (
        <EmptyState title="Could not load" body={error} />
      ) : cards.length === 0 ? (
        <EmptyState
          title="No published results yet"
          body="Report cards appear the moment the school publishes them. You'll get an email when that happens."
        />
      ) : (
        <div className="space-y-5">
          {cards.map((report, i) => (
            <Reveal key={report.id} delay={i * 70}>
              <article className="overflow-hidden rounded-2xl border border-slate/15 bg-white card-elevate">
                <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 bg-navy px-5 py-4">
                  <div className="min-w-0">
                    <p className="truncate font-display text-lg text-parchment">
                      {report.term} · {report.session}
                    </p>
                    <p className="truncate font-mono text-xs text-parchment/70">
                      Published {new Date(report.publishedOn).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })} · position {report.position ? `${report.position} of ${report.classSize}` : "—"}
                    </p>
                  </div>
                  <StatusPill label="Published" tone="gold" />
                </header>

                <div className="grid grid-cols-2 gap-3 px-5 py-4 sm:grid-cols-4">
                  {[
                    ["Average", `${report.average}%`],
                    ["Position", report.position ? `${report.position}/${report.classSize}` : "—"],
                    ["Attendance", `${report.attendance.present}/${report.attendance.total} days`],
                    ["Subjects", String(report.subjects.length)],
                  ].map(([label, value]) => (
                    <div key={label} className="min-w-0">
                      <p className="text-xs uppercase tracking-wide text-slate">{label}</p>
                      <p className="truncate font-mono text-base text-navy">{value}</p>
                    </div>
                  ))}
                </div>

                <div className="overflow-x-auto border-t border-slate/12">
                  <table className="w-full min-w-[520px] text-sm">
                    <thead>
                      <tr className="text-left text-xs uppercase tracking-wide text-slate">
                        <th className="px-5 py-3 font-medium">Subject</th>
                        <th className="px-3 py-3 font-medium">CA ({report.caMax})</th>
                        <th className="px-3 py-3 font-medium">Exam ({report.examMax})</th>
                        <th className="px-3 py-3 font-medium">Total</th>
                        <th className="px-3 py-3 font-medium">Grade</th>
                        <th className="px-5 py-3 font-medium">Remark</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.subjects.map((s) => (
                        <tr key={s.subject} className="border-t border-slate/12">
                          <td className="px-5 py-3 text-navy">{s.subject}</td>
                          <td className="px-3 py-3 font-mono text-slate">{s.ca}</td>
                          <td className="px-3 py-3 font-mono text-slate">{s.exam}</td>
                          <td className="px-3 py-3 font-mono text-navy">{s.total}</td>
                          <td className="px-3 py-3 font-mono text-emerald">{s.grade}</td>
                          <td className="px-5 py-3 text-slate">{s.remark}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="space-y-3 border-t border-slate/12 px-5 py-4">
                  <Comment label="Principal" body={report.remark || "No remark added."} />
                </div>

                <div className="flex flex-col gap-2 border-t border-slate/12 px-5 py-4 sm:flex-row">
                  <Button
                    className="h-11 rounded-xl bg-brass text-navy hover:bg-brass/90"
                    onClick={() => printReportCard(report)}
                  >
                    <Download className="mr-2 h-4 w-4" /> Download PDF
                  </Button>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      )}

    </div>
  );
}

function Comment({ label, body }: { label: string; body: string }) {
  return (
    <div className="rounded-xl bg-parchment p-3">
      <p className="text-xs uppercase tracking-wide text-brass">{label}</p>
      <p className="mt-1 text-sm text-navy">{body}</p>
    </div>
  );
}
