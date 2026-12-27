import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ScrollText } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState } from "@/components/dashboard/primitives";
import { getSchoolActivityServer, type ActivityRow } from "@/lib/school-activity.server";

export const Route = createFileRoute("/principal/activity-log")({
  head: () => ({ meta: [{ title: "Activity Log — SchoolPay Lite" }] }),
  component: ActivityLog,
});

function ActivityLog() {
  const [rows, setRows] = useState<ActivityRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    getSchoolActivityServer({ data: {} }).then((r) => (r.ok ? setRows(r.rows) : setError(r.error)));
  }, []);

  return (
    <div>
      <PageHeader title="Activity Log" description="Important actions in your school: fee changes, exam decisions, uploads and class changes." />
      <SectionCard>
        {error ? (
          <p role="alert" className="text-sm text-destructive">{error}</p>
        ) : !rows ? (
          <p className="py-6 text-sm text-muted-foreground">Loading…</p>
        ) : rows.length === 0 ? (
          <EmptyState icon={ScrollText} title="Nothing recorded yet" description="Actions such as fee approvals and exam changes will appear here." />
        ) : (
          <ul className="divide-y divide-hairline">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-start justify-between gap-2 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{r.action}{r.detail ? <span className="font-normal text-muted-foreground"> · {r.detail}</span> : null}</p>
                  <p className="text-xs text-muted-foreground">by {r.actor}</p>
                </div>
                <span className="text-xs text-muted-foreground">{new Date(r.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  );
}
