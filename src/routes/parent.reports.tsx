import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Download, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useParent } from "@/components/parent/context";
import {
  EmptyState,
  Reveal,
  SectionHeading,
  StatusPill,
  VerifiedBadge,
} from "@/components/parent/primitives";
import type { ReportCard } from "@/lib/parent-mock";
import { cn } from "@/lib/utils";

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
  const [openReport, setOpenReport] = useState<ReportCard | null>(null);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <SectionHeading
        title="Report cards"
        subtitle="Only results the school has published are shown here."
      />

      {child.reportCards.length === 0 ? (
        <EmptyState
          title="No published results yet"
          body="Report cards appear the moment the school publishes them. You'll get an email when that happens."
        />
      ) : (
        <div className="space-y-5">
          {child.reportCards.map((report, i) => (
            <Reveal key={report.id} delay={i * 70}>
              <article className="overflow-hidden rounded-2xl border border-slate/15 bg-white card-elevate">
                <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 bg-navy px-5 py-4">
                  <div className="min-w-0">
                    <p className="truncate font-display text-lg text-parchment">
                      {report.term} · {report.session}
                    </p>
                    <p className="truncate font-mono text-xs text-parchment/70">
                      Published {report.published} · position {report.position}
                    </p>
                  </div>
                  <StatusPill label="Published" tone="gold" />
                </header>

                <div className="grid grid-cols-2 gap-3 px-5 py-4 sm:grid-cols-4">
                  {[
                    ["Average", `${report.average}%`],
                    ["Position", report.position],
                    ["Attendance", `${report.attendance.present}/${report.attendance.total}`],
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
                        <th className="px-3 py-3 font-medium">CA (40)</th>
                        <th className="px-3 py-3 font-medium">Exam (60)</th>
                        <th className="px-3 py-3 font-medium">Total</th>
                        <th className="px-3 py-3 font-medium">Grade</th>
                        <th className="px-5 py-3 font-medium">Rating</th>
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
                          <td className="px-5 py-3">
                            <Stars value={s.stars} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="space-y-3 border-t border-slate/12 px-5 py-4">
                  <Comment label="Class teacher" body={report.teacherComment} />
                  <Comment label="Principal" body={report.principalComment} />
                </div>

                <div className="flex flex-col gap-2 border-t border-slate/12 px-5 py-4 sm:flex-row">
                  <Button
                    className="h-11 rounded-xl bg-brass text-navy hover:bg-brass/90"
                    onClick={() => setOpenReport(report)}
                  >
                    <Download className="mr-2 h-4 w-4" /> Download PDF
                  </Button>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      )}

      <Dialog open={!!openReport} onOpenChange={(o) => !o && setOpenReport(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl border-slate/20 bg-parchment sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-xl text-navy">Report card PDF</DialogTitle>
          </DialogHeader>
          {openReport ? (
            <div className="overflow-hidden rounded-2xl border border-slate/20 bg-white">
              <div className="flex items-center gap-3 bg-navy px-5 py-4">
                <VerifiedBadge className="h-9 w-9" />
                <div className="min-w-0">
                  <p className="truncate font-display text-base text-parchment">{child.school}</p>
                  <p className="text-xs text-parchment/70">
                    {openReport.term} · {openReport.session}
                  </p>
                </div>
              </div>
              <dl className="divide-y divide-slate/15 px-5 py-2 text-sm">
                {[
                  ["Student", child.name],
                  ["Student ID", child.studentId],
                  ["Class", child.className],
                  ["Average", `${openReport.average}%`],
                  ["Position", openReport.position],
                  [
                    "Attendance",
                    `${openReport.attendance.present} of ${openReport.attendance.total} days`,
                  ],
                ].map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between gap-3 py-2.5">
                    <dt className="text-slate">{label}</dt>
                    <dd className="truncate text-right font-mono text-navy">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="bg-parchment px-5 py-3 text-xs text-slate">
                Demo document — generated PDFs come later.
              </p>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Stars({ value }: { value: number }) {
  return (
    <span className="flex gap-0.5">
      {Array.from({ length: 5 }, (_, i) => (
        <Star
          key={i}
          className={cn("h-3.5 w-3.5", i < value ? "fill-brass text-brass" : "text-slate/30")}
        />
      ))}
    </span>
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
