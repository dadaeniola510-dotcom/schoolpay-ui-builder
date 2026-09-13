/**
 * Finance — fee credit ledger.
 *
 * Lists every fee credit in the school that still has value left, and lets
 * finance staff apply a credit (full or partial) toward a specific pupil
 * invoice. All writes go through allocateFeeCreditServer, which re-authorises
 * the caller and re-derives the credit's school/pupil and the invoice's
 * outstanding balance server-side — the client only picks which credit, which
 * invoice, and how much.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Wallet, Loader2, Inbox, ArrowRight } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, Pill, Money } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth-context";
import {
  useSchoolFeeCredits,
  useSchoolPupils,
  useInvoices,
  useAsync,
  type FeeCreditRow,
  type PupilRow,
  type InvoiceRow,
  type FeeCreditAllocationRow,
} from "@/lib/supabase-data";
import { getSupabase } from "@/lib/supabase";
import { koboToNaira, outstanding, formatDate } from "@/lib/dashboard-utils";
import { allocateFeeCreditServer } from "@/lib/payment-declarations.server";

export const Route = createFileRoute("/finance/credits")({
  head: () => ({
    meta: [
      { title: "Fee Credits · SchoolPay Lite" },
      { name: "description", content: "Apply unused fee credits toward outstanding invoices." },
    ],
  }),
  component: FinanceCredits,
});

function pupilName(p: PupilRow | undefined): string {
  if (!p) return "—";
  return [p.first_name, p.last_name].filter(Boolean).join(" ") || "—";
}

function FinanceCredits() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: credits, loading, reload: reloadCredits } = useSchoolFeeCredits(schoolId);
  const { data: pupils } = useSchoolPupils(schoolId);
  const { data: invoices, reload: reloadInvoices } = useInvoices(schoolId);

  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [amount, setAmount] = useState("");

  const pupilById = useMemo(() => {
    const map = new Map<string, PupilRow>();
    (pupils ?? []).forEach((p) => map.set(p.id, p));
    return map;
  }, [pupils]);

  // Invoices grouped by pupil, keeping only those still owing something.
  const invoicesByPupil = useMemo(() => {
    const map = new Map<string, InvoiceRow[]>();
    (invoices ?? []).forEach((i) => {
      if (!i.pupil_id) return;
      if (i.status === "paid") return;
      const arr = map.get(i.pupil_id) ?? [];
      arr.push(i);
      map.set(i.pupil_id, arr);
    });
    return map;
  }, [invoices]);

  const list = credits ?? [];

  // Allocations for the currently-open credit (RLS-scoped to the school).
  const { data: allocations, reload: reloadAllocations } = useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !openId) return [];
    const { data, error } = await sb
      .from("fee_credit_allocations")
      .select("*")
      .eq("fee_credit_id", openId)
      .order("allocated_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as FeeCreditAllocationRow[];
  }, [openId]);

  async function apply(credit: FeeCreditRow) {
    const pupilInvoices = invoicesByPupil.get(credit.pupil_id) ?? [];
    const target = pupilInvoices[0];
    if (!target) {
      toast.error("This pupil has no outstanding invoice to apply the credit to.");
      return;
    }
    const amt = Math.round((Number(amount) || 0) * 100);
    if (!Number.isInteger(amt) || amt <= 0) {
      toast.error("Enter an amount greater than zero.");
      return;
    }
    setBusy(true);
    const res = await allocateFeeCreditServer({
      data: { feeCreditId: credit.id, invoiceId: target.id, amountKobo: amt },
    });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(
      `Applied ₦${Math.ceil(res.appliedKobo / 100).toLocaleString()} to invoice${
        res.newRemainingKobo > 0
          ? ` · ₦${Math.ceil(res.newRemainingKobo / 100).toLocaleString()} credit remaining`
          : " · credit fully used"
      }`,
    );
    setAmount("");
    reloadCredits();
    reloadInvoices();
    reloadAllocations();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fee credits"
        description="Unused credits from overpayments and reversals. Apply them toward outstanding invoices."
      />

      {loading ? (
        <div className="flex items-center gap-2 py-10 text-sm text-slate">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      ) : list.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="No available credits"
          description="Credits appear here when a payment overpays an invoice or is reversed."
        />
      ) : (
        <div className="space-y-3">
          {list.map((credit) => {
            const p = pupilById.get(credit.pupil_id);
            const pupilInvoices = invoicesByPupil.get(credit.pupil_id) ?? [];
            const target = pupilInvoices[0];
            const remainingNaira = koboToNaira(credit.remaining_amount_kobo);
            const invOutstanding = target ? outstanding(koboToNaira(target.total_kobo), koboToNaira(target.paid_kobo)) : 0;
            const defaultAmt = Math.min(remainingNaira, invOutstanding);
            const isOpen = openId === credit.id;
            return (
              <SectionCard key={credit.id}>
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-medium text-navy">{pupilName(p)}</p>
                      <Pill tone="gold">
                        <Wallet className="h-3 w-3" /> Credit
                      </Pill>
                    </div>
                    <p className="font-mono text-xs text-slate">
                      Created {formatDate(credit.created_at)} · Original ₦{koboToNaira(credit.original_amount_kobo).toLocaleString()}
                    </p>
                    {(allocations ?? []).filter((a) => a.fee_credit_id === credit.id).length > 0 && (
                      <p className="text-xs text-slate">
                        Allocated so far: ₦
                        {koboToNaira(
                          (allocations ?? [])
                            .filter((a) => a.fee_credit_id === credit.id)
                            .reduce((s, a) => s + a.amount_kobo, 0),
                        ).toLocaleString()}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <Money value={remainingNaira} className="text-lg font-mono text-navy" />
                    <span className="text-xs text-slate">remaining</span>
                  </div>
                </div>

                {!isOpen ? (
                  <div className="mt-4 border-t border-slate/12 pt-4">
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-xl border-slate/30 text-navy"
                      disabled={pupilInvoices.length === 0}
                      onClick={() => {
                        setOpenId(credit.id);
                        setAmount(defaultAmt > 0 ? String(defaultAmt) : "");
                      }}
                    >
                      <ArrowRight className="mr-1 h-4 w-4" />
                      {pupilInvoices.length === 0 ? "No outstanding invoice" : "Apply to invoice"}
                    </Button>
                  </div>
                ) : (
                  <div className="mt-4 space-y-3 border-t border-slate/12 pt-4">
                    {target ? (
                      <div className="space-y-1.5">
                        <Label className="text-navy">
                          Apply toward invoice {target.reference ?? target.id.slice(0, 8)}
                        </Label>
                        <p className="text-xs text-slate">
                          Outstanding: ₦{invOutstanding.toLocaleString()} · Status: {target.status ?? "unpaid"}
                        </p>
                        <div className="flex flex-wrap items-end gap-2">
                          <div className="space-y-1">
                            <Label className="text-xs text-slate">Amount (₦)</Label>
                            <Input
                              type="number"
                              min={1}
                              max={remainingNaira}
                              value={amount}
                              onChange={(e) => setAmount(e.target.value)}
                              className="w-40 border-slate/30 bg-white"
                              placeholder={String(defaultAmt)}
                            />
                          </div>
                          <Button
                            size="sm"
                            className="rounded-xl bg-emerald text-white hover:bg-emerald/90"
                            disabled={busy}
                            onClick={() => apply(credit)}
                          >
                            {busy ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
                            Apply credit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="rounded-xl text-slate"
                            onClick={() => setOpenId(null)}
                          >
                            Cancel
                          </Button>
                        </div>
                        {amount && Number(amount) > remainingNaira && (
                          <p className="text-xs text-destructive">
                            Enter ₦{remainingNaira.toLocaleString()} or less.
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-slate">This pupil has no outstanding invoice.</p>
                    )}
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
