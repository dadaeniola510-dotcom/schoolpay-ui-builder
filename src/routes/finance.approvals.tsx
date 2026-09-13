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
import { SectionCard, EmptyState, Pill, Money } from "@/components/dashboard/primitives";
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
  const [note, setNote] = useState("");
  const [reverseId, setReverseId] = useState<string | null>(null);
  const [reverseReason, setReverseReason] = useState("");

  const { data: declarations, loading, reload } = useSchoolDeclarations(schoolId, tab);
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
      toast.success("Clarification requested.");
      reload();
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

  return (
    <div className="space-y-6">
      <PageHeader title="Payment approvals" description="Review payments parents submitted for approval." />

      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
              tab === t ? "bg-navy text-parchment" : "bg-white text-navy border border-slate/20 hover:bg-slate/5"
            }`}
          >
            {TAB_LABELS[t]}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-3">
        <Input
          placeholder="Search parent or reference…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="max-w-xs border-slate/30 bg-white"
        />
        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          className="rounded-lg border border-slate/30 bg-white px-3 py-2 text-sm text-navy"
        >
          <option value="all">All classes</option>
          {(classes ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 py-10 text-sm text-slate">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      ) : list.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title={`No ${TAB_LABELS[tab].toLowerCase()} payments`}
          description="Parent-submitted payments will appear here."
        />
      ) : (
        <div className="space-y-3">
          {list.map((d) => {
            const p = pupilById.get(d.pupil_id);
            const inv = invoiceByPupil.get(d.pupil_id);
            const balance = inv ? outstanding(inv.total, inv.paid) : 0;
            const isBusy = busyId === d.id;
            return (
              <SectionCard key={d.id}>
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-medium text-navy">{pupilName(p)}</p>
                      <Pill tone="slate">{classNameById.get(p?.class_id ?? "") ?? "—"}</Pill>
                      <StatusPill status={d.status} />
                    </div>
                    <p className="font-mono text-xs text-slate">
                      {formatDate(d.payment_date)} · {methodLabel(d.method)} · Ref {d.reference ?? "—"}
                    </p>
                    <p className="text-xs text-slate">
                      Parent: {parentMap?.get(d.declared_by) ?? "—"}
                    </p>
                    {d.note && <p className="text-xs text-slate">Note: {d.note}</p>}
                    {d.review_note && <p className="text-xs text-slate">Finance: {d.review_note}</p>}
                    {d.proof_url && (
                      <a href={d.proof_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-navy underline">
                        Proof <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <Money value={koboToNaira(d.amount_kobo)} className="text-lg font-mono text-navy" />
                    <p className="text-xs text-slate">Outstanding: ₦{balance.toLocaleString()}</p>
                  </div>
                </div>

                {(tab === "pending" || tab === "needs_clarification") && (
                  <div className="mt-4 space-y-3 border-t border-slate/12 pt-4">
                    {noteFor === d.id && (
                      <div className="space-y-1.5">
                        <Label className="text-navy">Reason / note (optional)</Label>
                        <Textarea
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          rows={2}
                          className="border-slate/30 bg-white"
                          placeholder="e.g. Reference not found on bank statement"
                        />
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        className="rounded-xl bg-emerald text-white hover:bg-emerald/90"
                        disabled={isBusy}
                        onClick={() => approve(d)}
                      >
                        {isBusy ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-1 h-4 w-4" />}
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="rounded-xl border-slate/30 text-navy"
                        disabled={isBusy}
                        onClick={() => {
                          setNoteFor(d.id);
                          setNote("");
                          clarify(d);
                        }}
                      >
                        <HelpCircle className="mr-1 h-4 w-4" /> Request clarification
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="rounded-xl border-destructive/40 text-destructive"
                        disabled={isBusy}
                        onClick={() => {
                          if (noteFor !== d.id) {
                            setNoteFor(d.id);
                            setNote("");
                            return;
                          }
                          reject(d);
                        }}
                      >
                        <XCircle className="mr-1 h-4 w-4" /> {noteFor === d.id ? "Confirm reject" : "Reject"}
                      </Button>
                    </div>
                  </div>
                )}

                {tab === "approved" && d.approved_payment_id && (
                  <div className="mt-4 space-y-3 border-t border-slate/12 pt-4">
                    {reverseId === d.id && (
                      <div className="space-y-1.5">
                        <Label className="text-navy">Reason for reversal</Label>
                        <Textarea
                          value={reverseReason}
                          onChange={(e) => setReverseReason(e.target.value)}
                          rows={2}
                          className="border-slate/30 bg-white"
                          placeholder="Why is this payment being reversed?"
                        />
                        <p className="text-xs text-slate">
                          The original payment is preserved. If its fee credit was already used, the
                          reversal will be flagged for review instead of applied.
                        </p>
                      </div>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-xl border-destructive/40 text-destructive"
                      disabled={isBusy}
                      onClick={() => reverse(d)}
                    >
                      <RotateCcw className="mr-1 h-4 w-4" />
                      {reverseId === d.id ? "Confirm reverse" : "Reverse payment"}
                    </Button>
                  </div>
                )}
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
