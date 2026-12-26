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
import { Loader2, Inbox, ArrowRight } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { StatCard, SectionCard, EmptyState, Money } from "@/components/dashboard/primitives";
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

  const totalRemaining = list.reduce((t, c) => t + koboToNaira(c.remaining_amount_kobo), 0);
  const initials = (n: string) => n.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fee credits"
        description="Money a parent paid beyond what they owed, or money from a reversed payment. Apply it to that pupil's unpaid fees."
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard label="Credit available" value={<Money value={totalRemaining} />} tone="emerald" hint="Held for pupils, not yet applied" />
        <StatCard label="Pupils with credit" value={new Set(list.map((c) => c.pupil_id)).size} tone="navy" hint={`${list.length} credit${list.length === 1 ? "" : "s"} in total`} />
      </div>

      {loading ? (
        <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      ) : list.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="No credits right now"
          description="A credit appears here when a payment is more than the pupil owed, or when a payment is reversed."
        />
      ) : (
        <div className="space-y-4">
          {list.map((credit) => {
            const p = pupilById.get(credit.pupil_id);
            const pupilInvoices = invoicesByPupil.get(credit.pupil_id) ?? [];
            const target = pupilInvoices[0];
            const original = koboToNaira(credit.original_amount_kobo);
            const remainingNaira = koboToNaira(credit.remaining_amount_kobo);
            const used = Math.max(0, original - remainingNaira);
            const usedPct = original > 0 ? Math.min(100, Math.round((used / original) * 100)) : 0;
            const invOutstanding = target ? outstanding(koboToNaira(target.total_kobo), koboToNaira(target.paid_kobo)) : 0;
            const defaultAmt = Math.min(remainingNaira, invOutstanding);
            const isOpen = openId === credit.id;
            const name = pupilName(p);
            return (
              <SectionCard key={credit.id}>
                <div className="p-5">
                  <div className="flex items-start gap-4">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-navy/10 text-sm font-semibold text-navy">
                      {initials(name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-base font-semibold text-foreground">{name}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">Credit created {formatDate(credit.created_at)}</p>
                    </div>
                    <div className="text-right">
                      <Money value={remainingNaira} className="text-xl font-semibold text-emerald" />
                      <p className="mt-0.5 text-xs text-muted-foreground">available</p>
                    </div>
                  </div>

                  <div className="mt-4">
                    <div className="h-2 overflow-hidden rounded-full bg-secondary">
                      <div className="h-full rounded-full bg-emerald" style={{ width: `${100 - usedPct}%` }} />
                    </div>
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      ₦{original.toLocaleString("en-NG")} originally · ₦{used.toLocaleString("en-NG")} already applied
                    </p>
                  </div>

                  <div className="mt-4 border-t border-hairline pt-4">
                    {!isOpen ? (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-sm text-muted-foreground">
                          {target ? `Owes ₦${invOutstanding.toLocaleString("en-NG")} this term` : "Nothing owed right now, so there is nothing to apply it to."}
                        </p>
                        <Button
                          size="sm"
                          disabled={!target}
                          onClick={() => {
                            setOpenId(credit.id);
                            setAmount(defaultAmt > 0 ? String(defaultAmt) : "");
                          }}
                        >
                          <ArrowRight className="mr-1.5 h-4 w-4" /> Apply to fees
                        </Button>
                      </div>
                    ) : target ? (
                      <div className="space-y-3 rounded-xl bg-secondary/50 p-4">
                        <p className="text-sm">
                          Apply toward <span className="font-medium">{name}'s</span> unpaid fees (₦{invOutstanding.toLocaleString("en-NG")} owed).
                        </p>
                        <div className="flex flex-wrap items-end gap-3">
                          <div className="space-y-1">
                            <Label className="text-xs text-muted-foreground">Amount (₦)</Label>
                            <Input
                              type="number"
                              min={1}
                              max={remainingNaira}
                              value={amount}
                              onChange={(e) => setAmount(e.target.value)}
                              className="w-40 bg-card"
                              placeholder={String(defaultAmt)}
                            />
                          </div>
                          <Button size="sm" className="bg-emerald text-white hover:bg-emerald/90" disabled={busy} onClick={() => apply(credit)}>
                            {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
                            Apply credit
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setOpenId(null)}>Cancel</Button>
                        </div>
                        {amount && Number(amount) > remainingNaira ? (
                          <p className="text-xs text-destructive">The most you can apply is ₦{remainingNaira.toLocaleString("en-NG")}.</p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </div>
              </SectionCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
