/**
 * Finance — payment approvals workflow.
 *
 * Lists parent-submitted manual payment declarations, lets finance staff
 * approve / reject / request clarification, and shows each pupil's current
 * outstanding balance. All actions go through server functions that
 * re-authorise the caller (requireFeeManager) — the client never sets an
 * approval status, amount, or pupil/parent identity.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, XCircle, HelpCircle, Loader2, ExternalLink, Inbox, RotateCcw } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { StatCard, SectionCard, EmptyState, Pill, Money } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/auth-context";
import {
  useSchoolDeclarations,
  useSchoolPupils,
  useClasses,
  useInvoices,
  useAsync,
  type PaymentDeclarationRow,
  type PupilRow,
} from "@/lib/supabase-data";
import { getSupabase } from "@/lib/supabase";
import { koboToNaira, outstanding, formatDate } from "@/lib/dashboard-utils";
import {
  approvePaymentDeclarationServer,
  rejectPaymentDeclarationServer,
  requestClarificationDeclarationServer,
  reversePaymentServer,
} from "@/lib/payment-declarations.server";

export const Route = createFileRoute("/finance/approvals")({
  head: () => ({
    meta: [
      { title: "Payment Approvals · SchoolPay Lite" },
      { name: "description", content: "Review and approve parent-submitted fee payments." },
    ],
  }),
  component: FinanceApprovals,
});

const TABS = ["pending", "needs_clarification", "approved", "rejected"] as const;
type Tab = (typeof TABS)[number];
const TAB_LABELS: Record<Tab, string> = {
  pending: "Pending",
  needs_clarification: "Needs clarification",
  approved: "Approved",
  rejected: "Rejected",
};

function pupilName(p: PupilRow | undefined): string {
  if (!p) return "—";
  return [p.first_name, p.last_name].filter(Boolean).join(" ") || "—";
}

function methodLabel(m: string): string {
  return m
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function FinanceApprovals() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const [tab, setTab] = useState<Tab>("pending");
  const [query, setQuery] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [noteKind, setNoteKind] = useState<"reject" | "clarify">("reject");
  const [note, setNote] = useState("");
  const [reverseId, setReverseId] = useState<string | null>(null);
  const [reverseReason, setReverseReason] = useState("");

  const { data: declarations, loading, reload } = useSchoolDeclarations(schoolId, tab);
  const { data: pendingAll, reload: reloadPending } = useSchoolDeclarations(schoolId, "pending");
  const { data: pupils } = useSchoolPupils(schoolId);
  const { data: classes } = useClasses(schoolId);
  const { data: invoices, reload: reloadInvoices } = useInvoices(schoolId);

  const pupilById = useMemo(() => {
    const map = new Map<string, PupilRow>();
    (pupils ?? []).forEach((p) => map.set(p.id, p));
    return map;
  }, [pupils]);

  const classNameById = useMemo(() => {
    const map = new Map<string, string>();
    (classes ?? []).forEach((c) => map.set(c.id, c.name));
    return map;
  }, [classes]);

  const invoiceByPupil = useMemo(() => {
    const map = new Map<string, { total: number; paid: number }>();
    (invoices ?? []).forEach((i) => {
      if (i.pupil_id) map.set(i.pupil_id, { total: koboToNaira(i.total_kobo), paid: koboToNaira(i.paid_kobo) });
    });
    return map;
  }, [invoices]);

  // Parent names for the declarations (RLS-scoped to the finance user's school).
  const declaredByIds = useMemo(
    () => [...new Set((declarations ?? []).map((d) => d.declared_by).filter(Boolean))] as string[],
    [declarations],
  );
  const { data: parentMap } = useAsync(async () => {
    const sb = getSupabase();
    if (!sb || declaredByIds.length === 0) return new Map<string, string>();
    const { data } = await sb.from("profiles").select("id, full_name").in("id", declaredByIds);
    const m = new Map<string, string>();
    (data ?? []).forEach((p: any) => m.set(p.id, p.full_name ?? "—"));
    return m;
  }, [declaredByIds.join(",")]);

  const list = useMemo(() => {
    let rows = declarations ?? [];
    const q = query.trim().toLowerCase();
    if (q) {
      rows = rows.filter((d) => {
        const p = pupilById.get(d.pupil_id);
        return (
          pupilName(p).toLowerCase().includes(q) ||
          (d.reference ?? "").toLowerCase().includes(q)
        );
      });
    }
    if (classFilter !== "all") {
      rows = rows.filter((d) => pupilById.get(d.pupil_id)?.class_id === classFilter);
    }
    return rows;
  }, [declarations, query, classFilter, pupilById]);

  async function approve(d: PaymentDeclarationRow) {
    setBusyId(d.id);
    const res = await approvePaymentDeclarationServer({ data: { schoolId: schoolId!, declarationId: d.id } });
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(
      `Approved ₦${Math.ceil(d.amount_kobo / 100).toLocaleString()}${
        res.creditKobo > 0 ? ` · ₦${Math.ceil(res.creditKobo / 100).toLocaleString()} fee credit created` : ""
      }`,
    );
    reload();
    reloadPending();
    reloadInvoices();
  }

  async function reject(d: PaymentDeclarationRow) {
    setBusyId(d.id);
    const res = await rejectPaymentDeclarationServer({
      data: { schoolId: schoolId!, declarationId: d.id, note: note || null },
    });
    setBusyId(null);
    setNoteFor(null);
    setNote("");
    if (!res.ok) toast.error(res.error);
    else {
      toast.success("Payment rejected.");
      reload();
      reloadPending();
    }
  }

  async function clarify(d: PaymentDeclarationRow) {
    setBusyId(d.id);
    const res = await requestClarificationDeclarationServer({
      data: { schoolId: schoolId!, declarationId: d.id, note: note || null },
    });
    setBusyId(null);
    setNoteFor(null);
    setNote("");
    if (!res.ok) toast.error(res.error);
    else {
      toast.success("Clarification requested. The parent has been asked for more details.");
      reload();
      reloadPending();
    }
  }

  async function reverse(d: PaymentDeclarationRow) {
    if (!d.approved_payment_id) {
      toast.error("No linked payment to reverse.");
      return;
    }
    if (reverseId !== d.id) {
      setReverseId(d.id);
      setReverseReason("");
      return;
    }
    if (!reverseReason.trim()) {
      toast.error("Enter a reason for the reversal.");
      return;
    }
    setBusyId(d.id);
    const res = await reversePaymentServer({
      data: { schoolId: schoolId!, paymentId: d.approved_payment_id, reason: reverseReason },
    });
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(
      res.flagged
        ? "Flagged for review — the fee credit was already consumed."
        : "Payment reversed and credit reclaimed.",
    );
    setReverseId(null);
    setReverseReason("");
    reload();
    reloadInvoices();
  }

  const pendingCount = (pendingAll ?? []).length;
  const pendingTotal = (pendingAll ?? []).reduce((t, d) => t + koboToNaira(d.amount_kobo), 0);
  const initials = (n: string) => n.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payment approvals"
        description="Parents who paid by cash or bank transfer declare it here. Check it against your records, then approve."
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard label="Waiting for review" value={pendingCount} tone="gold" hint={pendingCount === 1 ? "payment to check" : "payments to check"} />
        <StatCard label="Value waiting" value={<Money value={pendingTotal} />} tone="navy" hint="Not counted as collected until approved" />
      </div>

      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => { setTab(t); setNoteFor(null); setReverseId(null); }}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
              tab === t ? "bg-navy text-parchment shadow-sm" : "border border-hairline bg-card text-foreground hover:bg-secondary"
            }`}
          >
            {TAB_LABELS[t]}
            {t === "pending" && pendingCount > 0 ? (
              <span className={`ml-2 rounded-full px-1.5 py-0.5 text-[11px] ${tab === t ? "bg-parchment/20" : "bg-gold-soft text-gold"}`}>{pendingCount}</span>
            ) : null}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <Input
          placeholder="Search pupil or reference"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="bg-card sm:max-w-xs"
        />
        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          className="h-9 rounded-md border border-input bg-card px-3 text-sm sm:w-48"
        >
          <option value="all">All classes</option>
          {(classes ?? []).map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      ) : list.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title={`No ${TAB_LABELS[tab].toLowerCase()} payments`}
          description={tab === "pending" ? "You're all caught up. New declarations from parents will show here." : "Nothing here yet."}
        />
      ) : (
        <div className="space-y-4">
          {list.map((d) => {
            const p = pupilById.get(d.pupil_id);
            const inv = invoiceByPupil.get(d.pupil_id);
            const balance = inv ? outstanding(inv.total, inv.paid) : 0;
            const amount = koboToNaira(d.amount_kobo);
            const isBusy = busyId === d.id;
            const parent = parentMap?.get(d.declared_by) ?? "—";
            const name = pupilName(p);
            return (
              <SectionCard key={d.id}>
                <div className="p-5">
                  <div className="flex items-start gap-4">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-navy/10 text-sm font-semibold text-navy">
                      {initials(name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-base font-semibold text-foreground">{name}</p>
                        <StatusPill status={d.status} />
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">{classNameById.get(p?.class_id ?? "") ?? "No class"} · Paid by {parent}</p>
                    </div>
                    <div className="text-right">
                      <Money value={amount} className="text-xl font-semibold text-foreground" />
                      <p className="mt-0.5 text-xs text-muted-foreground">declared</p>
                    </div>
                  </div>

                  <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl bg-secondary/50 p-4 text-sm sm:grid-cols-4">
                    <div><dt className="text-xs text-muted-foreground">Payment date</dt><dd className="mt-0.5 font-medium">{formatDate(d.payment_date)}</dd></div>
                    <div><dt className="text-xs text-muted-foreground">Method</dt><dd className="mt-0.5 font-medium">{methodLabel(d.method)}</dd></div>
                    <div><dt className="text-xs text-muted-foreground">Reference</dt><dd className="numeric mt-0.5 break-all font-medium">{d.reference ?? "None given"}</dd></div>
                    <div><dt className="text-xs text-muted-foreground">Pupil still owes</dt><dd className="mt-0.5 font-medium">₦{balance.toLocaleString("en-NG")}</dd></div>
                  </dl>

                  {(d.note || d.review_note || d.proof_url) && (
                    <div className="mt-3 space-y-1.5 text-sm">
                      {d.note ? <p className="text-muted-foreground"><span className="font-medium text-foreground">Parent's note:</span> {d.note}</p> : null}
                      {d.review_note ? <p className="text-muted-foreground"><span className="font-medium text-foreground">Finance note:</span> {d.review_note}</p> : null}
                      {d.proof_url ? (
                        <a href={d.proof_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-hairline px-3 py-1 text-xs font-medium text-foreground hover:bg-secondary">
                          View proof of payment <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : null}
                    </div>
                  )}

                  {(tab === "pending" || tab === "needs_clarification") && (
                    <div className="mt-4 space-y-3 border-t border-hairline pt-4">
                      {noteFor === d.id && (
                        <div className="space-y-1.5 rounded-xl border border-hairline bg-card p-3">
                          <Label className="text-foreground">
                            {noteKind === "reject" ? "Why are you rejecting this?" : "What do you need from the parent?"}
                          </Label>
                          <Textarea
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                            rows={2}
                            placeholder={noteKind === "reject" ? "e.g. We could not find this transfer on the bank statement" : "e.g. Please upload the bank receipt or confirm the date"}
                          />
                          <div className="flex gap-2 pt-1">
                            <Button
                              size="sm"
                              variant={noteKind === "reject" ? "destructive" : "default"}
                              disabled={isBusy || (noteKind === "clarify" && !note.trim())}
                              onClick={() => (noteKind === "reject" ? reject(d) : clarify(d))}
                            >
                              {isBusy ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
                              {noteKind === "reject" ? "Reject payment" : "Send request"}
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setNoteFor(null)}>Cancel</Button>
                          </div>
                        </div>
                      )}
                      {noteFor !== d.id && (
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" className="bg-emerald text-white hover:bg-emerald/90" disabled={isBusy} onClick={() => approve(d)}>
                            {isBusy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-1.5 h-4 w-4" />}
                            Approve ₦{amount.toLocaleString("en-NG")}
                          </Button>
                          <Button size="sm" variant="outline" disabled={isBusy} onClick={() => { setNoteKind("clarify"); setNoteFor(d.id); setNote(""); }}>
                            <HelpCircle className="mr-1.5 h-4 w-4" /> Ask for details
                          </Button>
                          <Button size="sm" variant="outline" className="text-destructive" disabled={isBusy} onClick={() => { setNoteKind("reject"); setNoteFor(d.id); setNote(""); }}>
                            <XCircle className="mr-1.5 h-4 w-4" /> Reject
                          </Button>
                        </div>
                      )}
                    </div>
                  )}

                  {tab === "approved" && d.approved_payment_id && (
                    <div className="mt-4 space-y-3 border-t border-hairline pt-4">
                      {reverseId === d.id && (
                        <div className="space-y-1.5 rounded-xl border border-hairline bg-card p-3">
                          <Label className="text-foreground">Reason for reversal</Label>
                          <Textarea value={reverseReason} onChange={(e) => setReverseReason(e.target.value)} rows={2} placeholder="Why is this payment being reversed?" />
                          <p className="text-xs text-muted-foreground">
                            The original payment is kept on record. If its fee credit was already used, the reversal is flagged for review instead.
                          </p>
                        </div>
                      )}
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" className="text-destructive" disabled={isBusy} onClick={() => reverse(d)}>
                          <RotateCcw className="mr-1.5 h-4 w-4" />
                          {reverseId === d.id ? "Confirm reversal" : "Reverse payment"}
                        </Button>
                        {reverseId === d.id ? <Button size="sm" variant="ghost" onClick={() => setReverseId(null)}>Cancel</Button> : null}
                      </div>
                    </div>
                  )}
                </div>
              </SectionCard>
            );
          })}
        </div>
      )}
    </div>
  );
}

function StatusPill({ status }: { status: PaymentDeclarationRow["status"] }) {
  const map: Record<string, { label: string; tone: "emerald" | "gold" | "danger" | "navy" }> = {
    pending: { label: "Pending", tone: "gold" },
    approved: { label: "Approved", tone: "emerald" },
    rejected: { label: "Rejected", tone: "danger" },
    needs_clarification: { label: "Needs clarification", tone: "navy" },
  };
  const s = map[status] ?? { label: status, tone: "gold" as const };
  return <Pill tone={s.tone}>{s.label}</Pill>;
}
