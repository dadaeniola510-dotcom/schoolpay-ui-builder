import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Check,
  Download,
  FileText,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

import {
  useSchools,
  usePendingApprovals,
  useAuditLog,
  useSchoolPayments,
  useAllNotes,
  useAllPastQuestions,
  useSharedLibraryFiles,
  useSuperAdmins,
  type SchoolRow,
  type ApprovalSchool,
  type AuditRow,
  type PaymentRow,
  type NoteRow,
  type PastQuestionRow,
  type SuperAdminRow,
  type SharedLibraryFileRow,
} from "@/lib/supabase-data";
import { markInReviewServer, approveSchoolServer, rejectSchoolServer, suspendSchoolServer, reactivateSchoolServer, confirmSubscriptionPaymentServer } from "@/lib/approve.server";
import { grantCreditsServer, type SchoolInsight } from "@/lib/platform-admin.server";
import { usePlatformOverview } from "./overview";
import { getAuditLogServer, listStaffServer } from "@/lib/platform-payments.server";
import { updateAdminServer, deleteAdminServer } from "@/lib/admin.server";
import { uploadSharedLibraryFileServer } from "@/lib/shared-library.server";
import { naira, koboToNaira, formatDate, formatDateTime } from "@/lib/dashboard-utils";
import { Chip, DocThumb, EmptyState, Panel, SectionHeader, statusTone } from "./shared";

const VERIFICATION_CHECKS = [
  "CAC / business registration",
  "Ministry of Education approval",
  "Owner phone number reached",
  "School address confirmed",
];

const th = "px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground";
const td = "px-4 py-3 text-sm text-foreground align-middle";
const rowBorder = "border-t border-border/70";

/* ------------------------------ Pending Approvals ------------------------------ */

export function PendingApprovals() {
  const { data: schools, loading, reload } = usePendingApprovals();
  const [selectedId, setSelectedId] = useState<string>("");
  const [notes, setNotes] = useState("");
  const [checks, setChecks] = useState<string[]>([]);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const pendingSchools = schools ?? [];
  const school = pendingSchools.find((s) => s.id === selectedId) ?? pendingSchools[0];

  // Opening an application tells the owner it is now being reviewed.
  const openedId = school?.id;
  useEffect(() => {
    if (openedId) void markInReviewServer({ data: { schoolId: openedId } });
  }, [openedId]);

  async function handleApprove(decision: "approved" | "provisional") {
    if (!school) return;
    setBusy(true);
    setFeedback(null);
    const res = await approveSchoolServer({
      data: {
        schoolId: school.id,
        decision,
        checks,
        ...(notes ? { notes } : {}),
      },
    });
    setBusy(false);
    if (!res.ok) {
      setFeedback(res.error);
      return;
    }
    setNotes("");
    setChecks([]);
    setFeedback(null);
    setSelectedId("");
    reload();
  }

  async function handleReject() {
    if (!school) return;
    setBusy(true);
    setFeedback(null);
    const res = await rejectSchoolServer({
      data: {
        schoolId: school.id,
        reason: reason || "Did not meet verification requirements.",
        ...(notes ? { notes } : {}),
      },
    });
    setBusy(false);
    if (!res.ok) {
      setFeedback(res.error);
      return;
    }
    setNotes("");
    setReason("");
    setFeedback(null);
    setSelectedId("");
    reload();
  }

  return (
    <div className="animate-load-in">
      <SectionHeader title="Pending Approvals" description="Review submitted registrations, verify documents, then decide." />
      <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <Panel className="overflow-hidden">
          <div className="border-b border-border px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Queue · <span className="num">{pendingSchools.length}</span>
            </p>
          </div>
          {loading ? (
            <p className="px-4 py-6 text-sm text-muted-foreground">Loading…</p>
          ) : pendingSchools.length === 0 ? (
            <EmptyState title="Queue is clear" body="New school registrations will land here for review." />
          ) : (
            <ul className="max-h-[560px] overflow-y-auto">
              {pendingSchools.map((s) => (
                <li key={s.id}>
                  <button
                    onClick={() => setSelectedId(s.id)}
                    className={cn("w-full border-b border-border/70 px-4 py-3.5 text-left transition-colors hover:bg-parchment", (s.id === school?.id) && "bg-parchment")}
                  >
                    <p className="text-sm font-medium text-foreground">{s.name}</p>
                    <p className="num mt-1 text-xs text-muted-foreground">
                      {s.pupil_cap ? `~${s.pupil_cap} pupils` : "Pupil count not given"}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {school ? (
          <Panel className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-semibold">{school.name}</h2>
                <p className="num mt-1 text-xs text-muted-foreground">{school.id}</p>
              </div>
              <Chip tone={statusTone(school.status ?? "")}>{school.status ?? "—"}</Chip>
            </div>
            <dl className="mt-6 grid gap-x-8 gap-y-4 border-t border-border pt-5 sm:grid-cols-2">
              {[
                ["Owner", school.owner_name ?? "—"],
                ["Email", school.email ?? "—"],
                ["Phone", school.phone ?? "—"],
                ["Address", school.address ?? "—"],
                ["Estimated pupils", school.pupil_cap != null ? String(school.pupil_cap) : "—"],
                                ["School type", school.school_type ?? "—"],
                ["Structure", school.structure === "multi" ? "Multi-campus" : school.structure === "single" ? "Single school" : "—"],
                ["State", school.state ?? "—"],
                ["Existing website", school.existing_website_url ?? "—"],
                ["CAC number", school.cac_number ?? "—"],
                ["MOE number", school.moe_number ?? "—"],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs uppercase tracking-wide text-muted-foreground">{k}</dt>
                  <dd className="num mt-0.5 text-sm text-foreground">{v}</dd>
                </div>
              ))}
            </dl>

            {/* Verification documents */}
            {(school.cac_document_url || school.moe_document_url) ? (
              <div className="mt-6 border-t border-border pt-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Verification documents</p>
                <div className="mt-3 space-y-2">
                  {school.cac_document_url ? (
                    <div className="flex items-center justify-between rounded-lg border border-border bg-parchment/50 px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <FileText className="size-4 text-muted-foreground" />
                        <span className="text-sm">CAC Certificate</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button size="icon" variant="ghost" className="size-8" title="View" onClick={() => window.open(school.cac_document_url!, "_blank")}>
                          <ArrowUpRight className="size-4" />
                        </Button>
                        <Button size="icon" variant="ghost" className="size-8" title="Download" asChild>
                          <a href={school.cac_document_url} download>
                            <Download className="size-4" />
                          </a>
                        </Button>
                      </div>
                    </div>
                  ) : null}
                  {school.moe_document_url ? (
                    <div className="flex items-center justify-between rounded-lg border border-border bg-parchment/50 px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <FileText className="size-4 text-muted-foreground" />
                        <span className="text-sm">MOE Approval Document</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button size="icon" variant="ghost" className="size-8" title="View" onClick={() => window.open(school.moe_document_url!, "_blank")}>
                          <ArrowUpRight className="size-4" />
                        </Button>
                        <Button size="icon" variant="ghost" className="size-8" title="Download" asChild>
                          <a href={school.moe_document_url} download>
                            <Download className="size-4" />
                          </a>
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="mt-6 border-t border-border pt-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Verification documents</p>
                <p className="mt-2 rounded-lg border border-dashed border-border bg-parchment/40 px-4 py-3 text-sm text-muted-foreground">
                  No documents uploaded.
                </p>
              </div>
            )}

            <div className="mt-6 border-t border-border pt-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Verification checklist</p>
              <p className="mt-1 text-xs text-muted-foreground">Tick what you have confirmed. This is saved with your decision.</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {VERIFICATION_CHECKS.map((c) => {
                  const on = checks.includes(c);
                  return (
                    <label
                      key={c}
                      className={cn(
                        "flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm transition-colors",
                        on ? "border-deep-emerald/40 bg-deep-emerald/5" : "border-border hover:bg-parchment/60",
                      )}
                    >
                      <input
                        type="checkbox"
                        className="size-4 accent-[var(--deep-emerald,#1f6f5c)]"
                        checked={on}
                        onChange={() => setChecks((prev) => (on ? prev.filter((x) => x !== c) : [...prev, c]))}
                      />
                      {c}
                    </label>
                  );
                })}
              </div>
            </div>
            <div className="mt-6 border-t border-border pt-5">
              <Label htmlFor="call-notes" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Review notes</Label>
              <p className="mt-1 text-xs text-muted-foreground">Internal record of the review. The owner sees this only if you reject.</p>
              <Textarea id="call-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Summary of the verification: contact reached, details confirmed, anything outstanding." className="mt-2 min-h-28" />
            </div>
            <div className="mt-6 border-t border-border pt-5">
              <Label htmlFor="reject-reason" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Reason for rejection</Label>
              <p className="mt-1 text-xs text-muted-foreground">Only needed if you reject. This message is shown to the school owner.</p>
              <Input id="reject-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. The CAC certificate is not legible. Please upload a clearer copy." className="mt-2" />
            </div>
            {feedback ? <p className="mt-3 text-xs text-destructive">{feedback}</p> : null}
            <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-border pt-5">
              <Button className="bg-brass-gold text-accent-foreground hover:bg-brass-gold/90" disabled={busy} onClick={() => handleApprove("approved")}>Approve school</Button>
              <Button variant="outline" disabled={busy} onClick={() => handleApprove("provisional")}>Approve provisionally</Button>
              <Button className="ml-auto bg-slate text-primary-foreground hover:bg-slate/90" disabled={busy} onClick={handleReject}>Reject</Button>
            </div>
          </Panel>
        ) : (
          <Panel><EmptyState title="Nothing to review" body="No pending school registrations." /></Panel>
        )}
      </div>
    </div>
  );
}

/* ---------------------------------- All Schools ---------------------------------- */

export function AllSchools() {
  const { overview, loading, reload } = usePlatformOverview();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [grantFor, setGrantFor] = useState<SchoolInsight | null>(null);
  const [credits, setCredits] = useState("50");
  const [reason, setReason] = useState("");
  const [granting, setGranting] = useState(false);

  async function toggleSuspend(schoolId: string, isSuspended: boolean) {
    setBusyId(schoolId);
    const res = isSuspended
      ? await reactivateSchoolServer({ data: { schoolId } })
      : await suspendSchoolServer({ data: { schoolId } });
    setBusyId(null);
    if (res.ok) {
      toast.success(isSuspended ? "School reactivated" : "School suspended");
      reload();
    } else {
      toast.error(res.error ?? "Something went wrong");
    }
  }

  async function grant() {
    if (!grantFor) return;
    setGranting(true);
    const res = await grantCreditsServer({ data: { schoolId: grantFor.id, credits: Number(credits), reason } });
    setGranting(false);
    if (!res.ok) return toast.error(res.error);
    toast.success(`${credits} credits added to ${grantFor.name}`);
    setGrantFor(null);
    setReason("");
    reload();
  }

  const rows = useMemo(() => {
    return (overview?.insights ?? [])
      .filter((s) => s.name.toLowerCase().includes(query.toLowerCase()))
      .filter((s) => status === "all" || s.status === status);
  }, [overview, query, status]);

  return (
    <div className="animate-load-in">
      <SectionHeader title="All Schools" description="Every school on the platform: size, licence, messaging credits and status." />
      <Panel className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-border p-4">
          <div className="relative min-w-56 flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search schools" className="pl-9" />
          </div>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="pending">Awaiting approval</SelectItem>
              <SelectItem value="suspended">Suspended</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {loading ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">Loading…</p>
        ) : rows.length === 0 ? (
          <EmptyState title="No schools match" body="Try a different search term or clear the filters." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px]">
              <thead>
                <tr>
                  <th className={th}>School</th>
                  <th className={th}>Status</th>
                  <th className={th}>Pupils</th>
                  <th className={th}>Licence</th>
                  <th className={th}>Support until</th>
                  <th className={th}>Credits</th>
                  <th className={cn(th, "text-right")}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id} className={cn(rowBorder, "transition-colors hover:bg-parchment/70")}>
                    <td className={td}>
                      <p className="font-medium">{s.name}{s.founding ? <span className="ml-2 text-[10px] font-semibold uppercase text-brass-gold">Founding</span> : null}</p>
                      <p className="text-xs text-muted-foreground">{s.state ?? "—"} · {s.paystackConnected ? "Paystack connected" : "Paystack not connected"}</p>
                    </td>
                    <td className={td}><Chip tone={statusTone(s.status)}>{s.status}</Chip></td>
                    <td className={cn(td, "num")}>{s.pupils} <span className="text-xs text-muted-foreground">({s.size})</span></td>
                    <td className={td}><Chip tone={s.licencePaid ? "emerald" : "gold"}>{s.licencePaid ? "Paid" : "Not paid"}</Chip></td>
                    <td className={cn(td, "num text-muted-foreground")}>{s.supportEndsOn ? formatDate(s.supportEndsOn.slice(0, 10)) : "—"}</td>
                    <td className={cn(td, "num")}>{s.credits}</td>
                    <td className={cn(td, "text-right")}>
                      <div className="flex justify-end gap-2">
                        <Button variant="outline" size="sm" onClick={() => setGrantFor(s)}>Add credits</Button>
                        {s.status === "active" || s.status === "suspended" ? (
                          <Button variant="outline" size="sm" disabled={busyId === s.id} onClick={() => toggleSuspend(s.id, s.status === "suspended")}>
                            {busyId === s.id ? "…" : s.status === "suspended" ? "Reactivate" : "Suspend"}
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Dialog open={!!grantFor} onOpenChange={(o) => !o && setGrantFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add messaging credits</DialogTitle>
            <DialogDescription>{grantFor?.name} · current balance {grantFor?.credits ?? 0} credits. This is recorded in the audit log.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="g-credits">Credits</Label>
              <Input id="g-credits" type="number" min={1} max={5000} value={credits} onChange={(e) => setCredits(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="g-reason">Reason</Label>
              <Input id="g-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Pilot school goodwill credits" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setGrantFor(null)} disabled={granting}>Cancel</Button>
            <Button className="bg-brass-gold text-accent-foreground hover:bg-brass-gold/90" onClick={grant} disabled={granting || !reason.trim()}>
              {granting ? "Adding…" : "Add credits"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* -------------------------------- Platform Totals -------------------------------- */

export function PlatformTotals() {
  const { overview, loading } = usePlatformOverview();
  if (loading || !overview) {
    return (
      <div className="animate-load-in">
        <SectionHeader title="Platform Totals" description="Everything moving through SchoolPay Lite, at a glance." />
        <p className="text-sm text-muted-foreground">Loading…</p>
      </div>
    );
  }
  const stats = [
    { label: "Schools", value: String(overview.schools.total), sub: `${overview.schools.active} active · ${overview.schools.pending} awaiting approval` },
    { label: "Pupils", value: overview.pupils.toLocaleString("en-NG"), sub: "Across all schools" },
    { label: "Licences paid", value: String(overview.licencesPaid), sub: naira(overview.licenceRevenueKobo / 100) + " collected" },
    { label: "Premium AI", value: naira(overview.aiRevenueKobo / 100), sub: "Collected to date" },
  ];
  return (
    <div className="animate-load-in">
      <SectionHeader title="Platform Totals" description="Everything moving through SchoolPay Lite, at a glance." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((s) => (
          <Panel key={s.label} className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{s.label}</p>
            <p className="num mt-3 text-2xl font-semibold text-foreground">{s.value}</p>
            <p className="mt-2 text-xs text-muted-foreground">{s.sub}</p>
          </Panel>
        ))}
      </div>
    </div>
  );
}

/* ----------------------------------- Audit Log ----------------------------------- */

export function AuditLog() {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof getAuditLogServer>> | null>(null);
  const [query, setQuery] = useState("");
  useEffect(() => {
    getAuditLogServer({ data: { limit: 200 } }).then(setRows).catch(() => setRows({ ok: false, error: "Could not load the audit log." }));
  }, []);

  const list = rows && rows.ok ? rows.rows : [];
  const filtered = list.filter((r) =>
    !query.trim() || `${r.actor} ${r.action} ${r.entity ?? ""} ${r.school ?? ""}`.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <div className="animate-load-in">
      <SectionHeader title="Audit Log" description="Every consequential action, newest first." />
      <Panel className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-border p-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search person, action or school…" className="pl-9" />
          </div>
        </div>
        {!rows ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">Loading…</p>
        ) : !rows.ok ? (
          <p className="px-4 py-6 text-sm text-destructive">{rows.error}</p>
        ) : filtered.length === 0 ? (
          <EmptyState title="No entries" body="Nothing was recorded yet." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px]">
              <thead>
                <tr>
                  <th className={th}>When</th>
                  <th className={th}>Who</th>
                  <th className={th}>What happened</th>
                  <th className={th}>School</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id} className={rowBorder}>
                    <td className={cn(td, "num whitespace-nowrap text-muted-foreground")}>{formatDateTime(r.at)}</td>
                    <td className={cn(td, "font-medium")}>{r.actor}</td>
                    <td className={td}>{r.action}</td>
                    <td className={cn(td, "text-muted-foreground")}>{r.school ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

/* --------------------------------- Shared Library --------------------------------- */

export function SharedLibrary() {
  const { data: notes, loading: notesLoading } = useAllNotes();
  const { data: pastQs, loading: pastLoading } = useAllPastQuestions();
  const { data: uploads, loading: uploadsLoading, reload: reloadUploads } = useSharedLibraryFiles();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [kind, setKind] = useState<"note" | "past_question">("note");
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [year, setYear] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const noteUploads = (uploads ?? []).filter((u) => u.kind === "note");
  const pastUploads = (uploads ?? []).filter((u) => u.kind === "past_question");

  async function handleUpload() {
    setError(null);
    if (!file || !title.trim()) {
      setError("Enter a title and choose a file.");
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setError("That file is larger than 25 MB. Please choose a smaller file.");
      return;
    }
    setBusy(true);
    try {
      const fileBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = reader.result as string;
          resolve(result.slice(result.indexOf(",") + 1));
        };
        reader.onerror = () => reject(new Error("Could not read the file."));
        reader.readAsDataURL(file);
      });
      const res = await uploadSharedLibraryFileServer({
        data: {
          kind,
          title: title.trim(),
          ...(subject.trim() ? { subject: subject.trim() } : {}),
          ...(year ? { year: Number(year) } : {}),
          fileName: file.name,
          fileBase64,
        },
      });
      if (!res.ok) {
        setError(res.error);
        toast.error(res.error);
        return;
      }
      toast.success("File uploaded to the shared library");
      setDialogOpen(false);
      setTitle("");
      setSubject("");
      setYear("");
      setFile(null);
      reloadUploads();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Upload failed. Please try again.";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  function uploadCard(f: SharedLibraryFileRow) {
    return (
      <Panel key={`upload-${f.id}`} className="p-4 transition-shadow hover:shadow-card">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-parchment p-2 text-brass-gold"><FileText className="h-5 w-5" /></div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium leading-snug text-foreground">{f.title}</p>
            <span className="num text-xs text-muted-foreground">
              {f.kind === "past_question" ? `${f.subject ?? "—"} · ${f.year ?? "—"} · ` : ""}
              {formatDate(f.created_at.slice(0, 10))}
            </span>
          </div>
          <a
            href={f.file_url}
            target="_blank"
            rel="noreferrer"
            className="shrink-0 rounded-lg border border-border p-2 text-muted-foreground transition-colors hover:bg-parchment hover:text-foreground"
            aria-label={`Download ${f.title}`}
          >
            <Download className="h-4 w-4" />
          </a>
        </div>
      </Panel>
    );
  }

  const notesEmpty = (notes ?? []).length === 0 && noteUploads.length === 0;
  const pastEmpty = (pastQs ?? []).length === 0 && pastUploads.length === 0;

  return (
    <div className="animate-load-in">
      <SectionHeader
        title="Shared Library"
        description="Teaching material every school on the platform can pull from."
        action={
          <Dialog open={dialogOpen} onOpenChange={(o) => { setDialogOpen(o); if (o) setError(null); }}>
            <DialogTrigger asChild>
              <Button className="bg-brass-gold text-accent-foreground hover:bg-brass-gold/90">
                <Upload className="mr-2 h-4 w-4" /> Upload New
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Upload to Shared Library</DialogTitle>
                <DialogDescription>
                  The file becomes available to every school on the platform.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-2">
                <div className="space-y-2">
                  <Label>Type</Label>
                  <Select value={kind} onValueChange={(v) => setKind(v as "note" | "past_question")}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="note">Note</SelectItem>
                      <SelectItem value="past_question">Past Question</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="sl-title">Title</Label>
                  <Input id="sl-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Introduction to Photosynthesis" />
                </div>
                {kind === "past_question" && (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label htmlFor="sl-subject">Subject</Label>
                      <Input id="sl-subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Biology" />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="sl-year">Year</Label>
                      <Input id="sl-year" type="number" value={year} onChange={(e) => setYear(e.target.value)} placeholder="e.g. 2025" />
                    </div>
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="sl-file">File (PDF, image, or document · max 25 MB)</Label>
                  <Input
                    id="sl-file"
                    type="file"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                    accept=".pdf,.doc,.docx,.ppt,.pptx,.jpg,.jpeg,.png,.webp,image/*"
                  />
                  {file && <p className="text-xs text-muted-foreground">{file.name}</p>}
                </div>
              </div>
              {error && (
                <p className="text-sm font-medium text-destructive" role="alert">{error}</p>
              )}
              <DialogFooter>
                <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={busy}>Cancel</Button>
                <Button className="bg-brass-gold text-accent-foreground hover:bg-brass-gold/90" onClick={handleUpload} disabled={busy || !file || !title.trim()}>
                  {busy ? (<><Loader2 className="mr-2 h-4 w-4 animate-spin" />Uploading…</>) : "Upload"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        }
      />
      <Tabs defaultValue="notes">
        <TabsList>
          <TabsTrigger value="notes">Notes</TabsTrigger>
          <TabsTrigger value="past">Past Questions</TabsTrigger>
        </TabsList>
        <TabsContent value="notes" className="mt-5 animate-load-in">
          {notesLoading || uploadsLoading ? <p className="py-6 text-sm text-muted-foreground">Loading…</p> : notesEmpty ? (
            <EmptyState title="Nothing here yet" body="Upload the first file to share it with every school." />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {(notes ?? []).map((f) => (
                <Panel key={f.id} className="p-4 transition-shadow hover:shadow-card">
                  <div className="flex items-start gap-3">
                    <div className="rounded-lg bg-parchment p-2 text-brass-gold"><FileText className="h-5 w-5" /></div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium leading-snug text-foreground">{f.title}</p>
                      <span className="num text-xs text-muted-foreground">{formatDate(f.created_at.slice(0, 10))}</span>
                    </div>
                  </div>
                </Panel>
              ))}
              {noteUploads.map(uploadCard)}
            </div>
          )}
        </TabsContent>
        <TabsContent value="past" className="mt-5 animate-load-in">
          {pastLoading || uploadsLoading ? <p className="py-6 text-sm text-muted-foreground">Loading…</p> : pastEmpty ? (
            <EmptyState title="Nothing here yet" body="Upload the first file to share it with every school." />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {(pastQs ?? []).map((f) => (
                <Panel key={f.id} className="p-4 transition-shadow hover:shadow-card">
                  <div className="flex items-start gap-3">
                    <div className="rounded-lg bg-parchment p-2 text-brass-gold"><FileText className="h-5 w-5" /></div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium leading-snug text-foreground">{f.title}</p>
                      <span className="num text-xs text-muted-foreground">{f.subject ?? "—"} · {f.year ?? "—"}</span>
                    </div>
                  </div>
                </Panel>
              ))}
              {pastUploads.map(uploadCard)}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

/* ------------------------------ Subscription Payments ------------------------------ */

export function SubscriptionPayments() {
  const { data: payments, loading, reload } = useSchoolPayments(null);
  const { data: schools } = useSchools();
  const [confirmedIds, setConfirmedIds] = useState<Set<string>>(new Set());
  const [busyId, setBusyId] = useState<string | null>(null);

  async function confirmPayment(paymentId: string) {
    setBusyId(paymentId);
    const res = await confirmSubscriptionPaymentServer({ data: { paymentId } });
    setBusyId(null);
    if (res.ok) {
      setConfirmedIds((prev) => new Set(prev).add(paymentId));
      toast.success("Payment confirmed");
      reload();
    } else {
      toast.error(res.error ?? "Something went wrong");
    }
  }

  const schoolMap = new Map((schools ?? []).map((s) => [s.id, s]));
  const allPayments = (payments ?? []).filter((p) => p.payment_type === "subscription");
  const pending = allPayments.filter((p) => p.status === "pending" && !confirmedIds.has(p.id));
  const confirmed = allPayments.filter((p) => p.status === "success" || confirmedIds.has(p.id));

  return (
    <div className="animate-load-in">
      <SectionHeader title="Subscription Payments" description="Manual bank transfers awaiting confirmation." />
      <Panel className="overflow-hidden">
        <div className="border-b border-border px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Pending · <span className="num">{pending.length}</span></p>
        </div>
        {loading ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">Loading…</p>
        ) : pending.length === 0 ? (
          <EmptyState title="All caught up" body="Every submitted payment has been confirmed." />
        ) : (
          <div className="overflow-x-auto"><table className="w-full min-w-[640px]">
            <thead>
              <tr>
                <th className={th}>School</th>
                <th className={cn(th, "text-right")}>Amount</th>
                <th className={th}>Reference</th>
                <th className={cn(th, "text-right")}>Action</th>
              </tr>
            </thead>
            <tbody>
              {pending.map((r) => (
                <tr key={r.id} className={rowBorder}>
                  <td className={td}><p className="font-medium">{schoolMap.get(r.school_id)?.name ?? "—"}</p></td>
                  <td className={cn(td, "num text-right")}>{naira(koboToNaira(r.amount_kobo))}</td>
                  <td className={cn(td, "num text-muted-foreground")}>{r.reference ?? "—"}</td>
                  <td className={cn(td, "text-right")}>
                    <Button size="sm" className="bg-deep-emerald text-primary-foreground hover:bg-deep-emerald/90" disabled={busyId === r.id} onClick={() => confirmPayment(r.id)}>
                      <Check className="mr-1.5 h-4 w-4" /> {busyId === r.id ? "Confirming…" : "Confirm"}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </Panel>

      <h2 className="mt-8 mb-3 font-display text-lg font-semibold">Recently Confirmed</h2>
      <Panel className="overflow-hidden">
        {confirmed.length === 0 ? (
          <EmptyState title="No confirmations yet" body="Payments you confirm above appear here." />
        ) : (
          <div className="overflow-x-auto"><table className="w-full min-w-[640px]">
            <thead>
              <tr>
                <th className={th}>School</th>
                <th className={cn(th, "text-right")}>Amount</th>
                <th className={th}>Reference</th>
                <th className={cn(th, "text-right")}>Status</th>
              </tr>
            </thead>
            <tbody>
              {confirmed.map((r) => (
                <tr key={r.id} className={rowBorder}>
                  <td className={td}>{schoolMap.get(r.school_id)?.name ?? "—"}</td>
                  <td className={cn(td, "num text-right")}>{naira(koboToNaira(r.amount_kobo))}</td>
                  <td className={cn(td, "num text-muted-foreground")}>{r.reference ?? "—"}</td>
                  <td className={cn(td, "text-right")}><Chip tone="emerald">Confirmed</Chip></td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </Panel>
    </div>
  );
}

/* ----------------------- Manage Staff Accounts (Super Admin only) ----------------------- */

export function ManageStaff() {
  const [staffRes, setStaffRes] = useState<Awaited<ReturnType<typeof listStaffServer>> | null>(null);
  const reload = () => { listStaffServer().then(setStaffRes).catch(() => setStaffRes({ ok: false, error: "Could not load staff." })); };
  useEffect(reload, []);
  const loading = !staffRes;
  const staff = staffRes && staffRes.ok ? staffRes.staff : [];
  const [editing, setEditing] = useState<(typeof staff)[number] | null>(null);
  const [deleting, setDeleting] = useState<(typeof staff)[number] | null>(null);
  const [eName, setEName] = useState("");
  const [eRole, setERole] = useState<"admin" | "super_admin">("admin");
  const [ePass, setEPass] = useState("");
  const [eBusy, setEBusy] = useState(false);
  const canManage = !!(staffRes && staffRes.ok && staffRes.canManage);
  const myId = staffRes && staffRes.ok ? staffRes.me : "";
  async function saveEdit() {
    if (!editing) return;
    setEBusy(true);
    const r = await updateAdminServer({ data: { userId: editing.userId, name: eName, role: eRole, ...(ePass ? { password: ePass } : {}) } });
    setEBusy(false);
    if (!r.ok) return toast.error(r.error);
    toast.success("Account updated");
    setEditing(null);
    reload();
  }
  async function confirmDelete() {
    if (!deleting) return;
    setEBusy(true);
    const r = await deleteAdminServer({ data: { userId: deleting.userId } });
    setEBusy(false);
    if (!r.ok) return toast.error(r.error);
    toast.success("Account deleted");
    setDeleting(null);
    reload();
  }
  const { data: allSchools } = useSchools();
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"admin" | "super_admin">("admin");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreate() {
    setError(null);
    if (!name.trim()) { setError("Enter the admin's full name."); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError("Enter a valid email."); return; }
    if (password.length < 8) { setError("Password must be at least 8 characters."); return; }

    setBusy(true);
    try {
      const { createAdminServer } = await import("@/lib/admin.server");
      const result = await createAdminServer({
        data: { name: name.trim(), email: email.trim(), password, role },
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success("Admin account created", { description: `${name} (${role})` });
      setName(""); setEmail(""); setPassword(""); setRole("admin");
      setCreateOpen(false);
      reload();
    } catch (err: any) {
      setError(err?.message ?? "Failed to create admin.");
    }
    setBusy(false);
  }

  return (
    <div className="animate-load-in">
      <SectionHeader
        title="Manage Staff Accounts"
        description="Platform staff with Admin or Super Admin access. Super Admin only."
        action={
          <Dialog open={createOpen} onOpenChange={(v) => { setCreateOpen(v); if (!v) setError(null); }}>
            <DialogTrigger asChild>
              <Button className="bg-brass-gold text-accent-foreground hover:bg-brass-gold/90">
                <Plus className="mr-2 h-4 w-4" /> Create Admin
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Create Platform Admin</DialogTitle>
                <DialogDescription>
                  Create a new admin account. They can sign in via the staff login page.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-2">
                <div className="space-y-1.5">
                  <Label htmlFor="admin-name">Full name</Label>
                  <Input id="admin-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Tolu Adigun" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="admin-email">Email</Label>
                  <Input id="admin-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@schoolpay.ng" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="admin-password">Password</Label>
                  <Input id="admin-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Minimum 8 characters" />
                </div>
                <div className="space-y-1.5">
                  <Label>Role</Label>
                  <RadioGroup value={role} onValueChange={(v) => setRole(v as "admin" | "super_admin")}>
                    <div className="flex items-center gap-2">
                      <RadioGroupItem value="admin" id="role-admin" />
                      <Label htmlFor="role-admin" className="text-sm font-normal">Admin — can manage schools, approvals, and payments</Label>
                    </div>
                    <div className="flex items-center gap-2">
                      <RadioGroupItem value="super_admin" id="role-super" />
                      <Label htmlFor="role-super" className="text-sm font-normal">Super Admin — full platform access including staff management</Label>
                    </div>
                  </RadioGroup>
                </div>
                {error ? <p className="text-xs text-destructive">{error}</p> : null}
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={busy}>Cancel</Button>
                <Button onClick={handleCreate} disabled={busy} className="bg-brass-gold text-accent-foreground hover:bg-brass-gold/90">
                  {busy ? "Creating…" : "Create admin"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        }
      />
      <Panel className="overflow-hidden">
        {loading ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">Loading…</p>
        ) : staff.length === 0 ? (
          <EmptyState title="No staff accounts" body="Create the first platform account to get started." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px]">
              <thead>
                <tr>
                  <th className={th}>Name</th>
                  <th className={th}>Role</th>
                  <th className={th}>Added</th>
                  <th className={cn(th, "text-right")}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {staff.map((s) => (
                  <tr key={s.userId} className={rowBorder}>
                    <td className={td}>
                      <p className="font-medium">{s.name ?? "—"}{s.userId === myId ? <span className="ml-2 text-xs text-muted-foreground">(you)</span> : null}</p>
                      <p className="text-xs text-muted-foreground">{s.email}</p>
                    </td>
                    <td className={td}><Chip tone={s.role === "super_admin" ? "gold" : "slate"}>{s.role === "super_admin" ? "Super Admin" : "Admin"}</Chip></td>
                    <td className={cn(td, "num whitespace-nowrap text-muted-foreground")}>{formatDate(s.createdAt.slice(0, 10))}</td>
                    <td className={cn(td, "text-right")}>
                      <div className="flex justify-end gap-2">
                        <Button variant="outline" size="sm" disabled={!canManage} onClick={() => { setEditing(s); setEName(s.name ?? ""); setERole(s.role); setEPass(""); }}>
                          <Pencil className="mr-1.5 h-3.5 w-3.5" /> Edit
                        </Button>
                        <Button variant="outline" size="sm" className="text-destructive" disabled={!canManage || s.userId === myId} onClick={() => setDeleting(s)}>
                          <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit account</DialogTitle>
            <DialogDescription>{editing?.email}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="e-name">Full name</Label>
              <Input id="e-name" value={eName} onChange={(e) => setEName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Role</Label>
              <RadioGroup value={eRole} onValueChange={(v) => setERole(v as "admin" | "super_admin")}>
                <div className="flex items-center gap-2"><RadioGroupItem value="admin" id="er-admin" /><Label htmlFor="er-admin" className="text-sm font-normal">Admin</Label></div>
                <div className="flex items-center gap-2"><RadioGroupItem value="super_admin" id="er-super" /><Label htmlFor="er-super" className="text-sm font-normal">Super Admin</Label></div>
              </RadioGroup>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="e-pass">New password</Label>
              <Input id="e-pass" type="password" value={ePass} onChange={(e) => setEPass(e.target.value)} placeholder="Leave empty to keep the current password" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)} disabled={eBusy}>Cancel</Button>
            <Button className="bg-brass-gold text-accent-foreground hover:bg-brass-gold/90" onClick={saveEdit} disabled={eBusy}>{eBusy ? "Saving…" : "Save changes"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this account?</DialogTitle>
            <DialogDescription>{deleting?.name ?? deleting?.email} will lose all platform access immediately. This can't be undone.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)} disabled={eBusy}>Cancel</Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={eBusy}>{eBusy ? "Deleting…" : "Delete account"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
