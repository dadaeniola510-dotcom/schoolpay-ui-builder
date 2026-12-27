import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Loader2, ClipboardCheck, CheckCircle2, XCircle, UserCheck } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, Pill, StatCard } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-context";
import { useAsync } from "@/lib/supabase-data";
import {
  listAdmissionApplicationsServer,
  decideAdmissionApplicationServer,
  type AdmissionApplicationRow,
} from "@/lib/admissions.server";

export const Route = createFileRoute("/principal/admissions")({
  head: () => ({
    meta: [
      { title: "Admissions — SchoolPay Lite" },
      {
        name: "description",
        content: "Review applications submitted from your public homepage.",
      },
      { property: "og:title", content: "Admissions — SchoolPay Lite" },
      {
        property: "og:description",
        content: "Review applications submitted from your public homepage.",
      },
    ],
  }),
  component: AdmissionsPage,
});

const STATUS_TONE: Record<AdmissionApplicationRow["status"], "gold" | "emerald" | "slate"> = {
  pending: "gold",
  accepted: "emerald",
  rejected: "slate",
};

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}

function ago(iso: string): string {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`;
}

function AdmissionsPage() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;

  const { data: applications, loading, reload } = useAsync<AdmissionApplicationRow[]>(async () => {
    if (!schoolId) return [];
    const r = await listAdmissionApplicationsServer({ data: { schoolId } });
    if (!r.ok) throw new Error(r.error);
    return r.applications;
  }, [schoolId]);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [filter, setFilter] = useState<"pending" | "accepted" | "rejected" | "all">("pending");
  const [query, setQuery] = useState("");

  const list = applications ?? [];
  const pending = list.filter((a) => a.status === "pending").length;
  const accepted = list.filter((a) => a.status === "accepted").length;
  const q = query.trim().toLowerCase();
  const shown = list.filter(
    (a) =>
      (filter === "all" || a.status === filter) &&
      (!q || [a.child_first_name, a.child_last_name, a.parent_name, a.parent_phone].join(" ").toLowerCase().includes(q)),
  );

  async function decide(app: AdmissionApplicationRow, decision: "accept" | "reject") {
    if (!schoolId) return;
    const who = [app.child_first_name, app.child_last_name].filter(Boolean).join(" ");
    if (!confirm(decision === "accept" ? `Accept ${who} and create the pupil record?` : `Reject ${who}'s application?`)) return;
    setBusyId(app.id);
    const r = await decideAdmissionApplicationServer({
      data: { schoolId, applicationId: app.id, decision },
    });
    setBusyId(null);
    if (!r.ok) {
      toast.error(r.error);
      return;
    }
    if (r.status === "accepted") {
      toast.success("Application accepted", {
        description: `${app.child_first_name} enrolled — Student ID ${r.admissionNo}`,
      });
    } else {
      toast.success("Application rejected", {
        description: `${app.child_first_name}'s application was marked rejected.`,
      });
    }
    reload();
  }

  return (
    <div>
      <PageHeader
        title="Admissions"
        description="Applications submitted from your public homepage. Accept an application to enrol the pupil instantly."
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total applications" value={list.length} className="stagger-1" />
        <StatCard label="Pending review" value={pending} tone="gold" className="stagger-2" />
        <StatCard label="Enrolled" value={accepted} tone="emerald" className="stagger-3" />
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        {(["pending", "accepted", "rejected", "all"] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={filter === f ? "rounded-full bg-navy px-3.5 py-1.5 text-xs font-medium text-navy-foreground" : "rounded-full border border-hairline px-3.5 py-1.5 text-xs text-muted-foreground hover:bg-secondary"}
          >
            {f === "all" ? "All" : f[0]!.toUpperCase() + f.slice(1)} ({f === "all" ? list.length : list.filter((a) => a.status === f).length})
          </button>
        ))}
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, parent or phone"
          className="ml-auto h-9 min-w-48 flex-1 rounded-full border border-hairline bg-card px-4 text-sm outline-none focus:border-navy sm:max-w-xs sm:flex-none"
        />
      </div>

      <div className="mt-4">
        {loading ? (
          <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading applications…
          </div>
        ) : list.length === 0 ? (
          <SectionCard title="Applications">
            <EmptyState
              icon={ClipboardCheck}
              title="No applications yet"
              description="When parents submit the Apply Now form on your public homepage, their applications will appear here for you to review."
            />
          </SectionCard>
        ) : shown.length === 0 ? (
          <SectionCard title="Applications">
            <EmptyState icon={ClipboardCheck} title="Nothing here" description="No application matches this filter or search." />
          </SectionCard>
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {shown.map((a) => {
              const child = [a.child_first_name, a.child_last_name].filter(Boolean).join(" ") || "—";
              return (
                <article key={a.id} className="rounded-2xl border border-hairline bg-card p-5 shadow-card">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-display text-lg">{child}</p>
                      <p className="text-xs text-muted-foreground">Applying for {a.class_name ?? "—"} · {ago(a.created_at)}</p>
                    </div>
                    <Pill tone={STATUS_TONE[a.status]}>{a.status === "pending" ? "Pending" : a.status === "accepted" ? "Accepted" : "Rejected"}</Pill>
                  </div>
                  <div className="mt-3 rounded-xl bg-secondary/50 p-3 text-sm">
                    <p className="font-medium">{a.parent_name}</p>
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                      <a href={`tel:${a.parent_phone}`} className="text-navy underline">{a.parent_phone}</a>
                      {a.parent_email ? <a href={`mailto:${a.parent_email}`} className="text-navy underline">{a.parent_email}</a> : null}
                    </div>
                  </div>
                  <div className="mt-4">
                    {a.status === "pending" ? (
                      <div className="flex gap-2">
                        <Button size="sm" onClick={() => decide(a, "accept")} disabled={busyId === a.id}>
                          {busyId === a.id ? <Loader2 className="size-3.5 animate-spin" /> : <UserCheck className="size-3.5" />} Accept and enrol
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => decide(a, "reject")} disabled={busyId === a.id}>
                          <XCircle className="size-3.5" /> Reject
                        </Button>
                      </div>
                    ) : a.status === "accepted" ? (
                      <p className="inline-flex items-center gap-1.5 text-sm text-emerald">
                        <CheckCircle2 className="size-4" /> Enrolled · Student ID <span className="numeric font-medium">{a.pupil_admission_no ?? "—"}</span>
                      </p>
                    ) : (
                      <p className="text-xs text-muted-foreground">Rejected. No further action.</p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
