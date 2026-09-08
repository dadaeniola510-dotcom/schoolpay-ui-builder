import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Loader2, ClipboardCheck, CheckCircle2, XCircle, UserCheck } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, Pill, StatCard } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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

  const list = applications ?? [];
  const pending = list.filter((a) => a.status === "pending").length;
  const accepted = list.filter((a) => a.status === "accepted").length;

  async function decide(app: AdmissionApplicationRow, decision: "accept" | "reject") {
    if (!schoolId) return;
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

      <div className="mt-6">
        {loading ? (
          <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading applications…
          </div>
        ) : list.length === 0 ? (
          <SectionCard title="Applications" description="No applications yet.">
            <EmptyState
              icon={ClipboardCheck}
              title="No applications yet"
              description="When parents submit the Apply Now form on your public homepage, their applications will appear here for you to review."
            />
          </SectionCard>
        ) : (
          <SectionCard
            title="Applications"
            description="Newest first. Accept to create the pupil record with a generated Student ID."
          >
            <div className="-mx-5 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-hairline">
                    <TableHead>Applicant</TableHead>
                    <TableHead>Class</TableHead>
                    <TableHead>Parent / guardian</TableHead>
                    <TableHead>Contact</TableHead>
                    <TableHead>Submitted</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Student ID</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {list.map((a) => (
                    <TableRow key={a.id} className="border-hairline">
                      <TableCell className="font-medium">
                        {[a.child_first_name, a.child_last_name].filter(Boolean).join(" ") || "—"}
                      </TableCell>
                      <TableCell>{a.class_name ?? "—"}</TableCell>
                      <TableCell>{a.parent_name}</TableCell>
                      <TableCell className="text-muted-foreground">
                        <div>{a.parent_phone}</div>
                        {a.parent_email ? <div className="text-xs">{a.parent_email}</div> : null}
                      </TableCell>
                      <TableCell className="text-muted-foreground">{formatDate(a.created_at)}</TableCell>
                      <TableCell>
                        <Pill tone={STATUS_TONE[a.status]}>
                          {a.status === "pending" ? "Pending" : a.status === "accepted" ? "Accepted" : "Rejected"}
                        </Pill>
                      </TableCell>
                      <TableCell className="numeric text-muted-foreground">
                        {a.pupil_admission_no ?? "—"}
                      </TableCell>
                      <TableCell>
                        {a.status === "pending" ? (
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              onClick={() => decide(a, "accept")}
                              disabled={busyId === a.id}
                            >
                              {busyId === a.id ? <Loader2 className="size-3.5 animate-spin" /> : <UserCheck className="size-3.5" />}
                              Accept
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => decide(a, "reject")}
                              disabled={busyId === a.id}
                            >
                              <XCircle className="size-3.5" />
                              Reject
                            </Button>
                          </div>
                        ) : a.status === "accepted" ? (
                          <span className="inline-flex items-center gap-1 text-xs text-emerald">
                            <CheckCircle2 className="size-3.5" /> Enrolled
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">No further action</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </SectionCard>
        )}
      </div>
    </div>
  );
}
