import { toast } from "sonner";
import { selectOptionalFeesServer } from "@/lib/fee-selections.server";
import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useParent } from "@/components/parent/context";
import { PaymentFlow } from "@/components/parent/payment-flow";
import {
  CountUp,
  EmptyState,
  Reveal,
  SectionHeading,
  StatusPill,
} from "@/components/parent/primitives";
import { formatNaira } from "@/lib/parent-mock";
import { usePupilFeeCredits } from "@/lib/supabase-data";

export const Route = createFileRoute("/parent/fees")({
  head: () => ({
    meta: [
      { title: "Fees & Payments — SchoolPay Lite Parent" },
      {
        name: "description",
        content: "Full term fee breakdown and every payment receipt for your child, in one table.",
      },
      { property: "og:title", content: "Fees & Payments — SchoolPay Lite Parent" },
      {
        property: "og:description",
        content: "Full term fee breakdown and every payment receipt for your child, in one table.",
      },
    ],
  }),
  component: FeesPage,
});

function FeesPage() {
  const { activeChild: child, paidFor, reloadChildren } = useParent();
  const [saving, setSaving] = useState(false);
  const toggleOptional = async (itemId: string, on: boolean) => {
    const ids = child.fees.breakdown.filter((l) => l.optional && (l.id === itemId ? on : l.selected)).map((l) => l.id);
    setSaving(true);
    try {
      const r = await selectOptionalFeesServer({ data: { pupilId: child.id, itemIds: ids } });
      if (!r.ok) toast.error(r.error);
      else reloadChildren();
    } catch {
      toast.error("Could not update. Try again.");
    } finally {
      setSaving(false);
    }
  };
  const [payOpen, setPayOpen] = useState(false);
  const paid = paidFor(child);
  const outstanding = Math.max(0, child.fees.termTotal - paid);
  const feeCredit = child.fees.feeCredit ?? 0;
  const { data: creditData } = usePupilFeeCredits(child.id);
  const credits = creditData?.credits ?? [];
  const allocations = creditData?.allocations ?? [];

  const toneFor = (status: string) =>
    status === "Paid" ? "good" : status === "Partly paid" ? "warn" : "neutral";

  return (
    <div className="mx-auto w-full max-w-5xl space-y-8">
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Term total", value: child.fees.termTotal },
          { label: "Paid to date", value: paid },
          { label: "Outstanding", value: outstanding },
          { label: "Fee credit", value: child.fees.feeCredit ?? 0 },
        ].map((item) => (
          <div key={item.label} className="rounded-2xl border border-slate/15 bg-white p-4 card-elevate">
            <p className="text-xs uppercase tracking-wide text-slate">{item.label}</p>
            <CountUp value={item.value} format={formatNaira} className="mt-1 block text-2xl text-navy" />
          </div>
        ))}
      </section>

      {feeCredit > 0 && (
        <div className="flex items-start gap-3 rounded-2xl border border-brass/30 bg-brass/5 p-4">
          <div className="min-w-0">
            <p className="text-sm font-medium text-navy">
              Fee Credit · {formatNaira(feeCredit)} available
            </p>
            <p className="mt-0.5 text-xs text-slate">
              This credit will automatically be applied to your next eligible school fee invoice.
            </p>
          </div>
        </div>
      )}

      {credits.length > 0 && (
        <Reveal>
          <section className="space-y-4">
            <SectionHeading
              title="Fee credit history"
              subtitle="Credit created from overpayments and how it has been used."
            />
            <div className="overflow-hidden rounded-2xl border border-slate/15 bg-white card-elevate">
              <ul className="divide-y divide-slate/12">
                {credits.map((c) => {
                  const used = (c.original_amount_kobo - c.remaining_amount_kobo) / 100;
                  const remaining = c.remaining_amount_kobo / 100;
                  const creditAllocs = allocations.filter((a) => a.fee_credit_id === c.id);
                  return (
                    <li key={c.id} className="px-4 py-3.5">
                      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-navy">
                            Credit · {formatNaira(c.original_amount_kobo / 100)}
                          </p>
                          <p className="truncate text-xs text-slate">
                            Used {formatNaira(used)} · Remaining {formatNaira(remaining)}
                          </p>
                        </div>
                        <StatusPill
                          label={remaining > 0 ? "Available" : "Fully used"}
                          tone={remaining > 0 ? "good" : "neutral"}
                        />
                      </div>
                      {creditAllocs.length > 0 && (
                        <ul className="mt-2 space-y-1 pl-3 border-l border-slate/15">
                          {creditAllocs.map((a) => (
                            <li key={a.id} className="text-xs text-slate">
                              {formatNaira(a.amount_kobo / 100)} applied to an invoice ·{" "}
                              {new Date(a.allocated_at).toLocaleDateString("en-GB", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              })}
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>
        </Reveal>
      )}

      <Reveal>
        <section className="space-y-4">
          <SectionHeading
            title="Fee breakdown"
            subtitle={`${child.fees.termLabel ?? "This term"} · due ${child.fees.dueDate}`}
            action={
              <Button
                className="rounded-xl bg-brass text-navy hover:bg-brass/90"
                disabled={outstanding === 0}
                onClick={() => setPayOpen(true)}
              >
                {outstanding === 0 ? "Fully paid" : "Pay now"}
              </Button>
            }
          />
          <div className="overflow-hidden rounded-2xl border border-slate/15 bg-white card-elevate">
            {child.fees.breakdown.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title="No fee structure set yet"
                  body="The school has not published a fee structure for this class. Please check back later or contact the school."
                />
              </div>
            ) : (
              <ul className="divide-y divide-slate/12">
                {child.fees.breakdown.map((line) => (
                  <li
                    key={line.id}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-navy">{line.label}</p>
                      <p className="truncate text-xs text-slate">
                        {line.optional ? "Optional · you choose" : "Compulsory"} · {line.term}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className={`font-mono text-sm ${line.optional && !line.selected ? "text-slate line-through" : "text-navy"}`}>{formatNaira(line.amount)}</span>
                      {line.optional ? (
                        <label className="flex items-center gap-1.5 text-xs text-slate">
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-[var(--brass,#b8893b)]"
                            checked={!!line.selected}
                            disabled={saving}
                            onChange={(e) => toggleOptional(line.id, e.target.checked)}
                          />
                          Add
                        </label>
                      ) : (
                        <StatusPill label={line.status} tone={toneFor(line.status)} />
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {child.fees.breakdown.length > 0 && (
            <p className="text-xs text-slate">
              {child.fees.minimumPaymentPercent >= 100
                ? "Full payment required for this class — instalments are not allowed."
                : `Instalments allowed — minimum ${child.fees.minimumPaymentPercent}% upfront.`}
            </p>
          )}
        </section>
      </Reveal>

      <Reveal delay={80}>
        <section className="space-y-4">
          <SectionHeading
            title="Payment submissions"
            subtitle="Payments you've submitted, awaiting the school's review."
          />
          {(child.declarations ?? []).filter((d) => d.status !== "Approved").length === 0 ? (
            <EmptyState
              title="No pending submissions"
              body="When you submit a payment by bank transfer or cash, it appears here until your school approves it."
            />
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate/15 bg-white card-elevate">
              <ul className="divide-y divide-slate/12">
                {(child.declarations ?? [])
                  .filter((d) => d.status !== "Approved")
                  .map((d) => (
                    <li
                      key={d.id}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-navy">
                          {d.reference} · {d.date} · {d.method}
                        </p>
                        {d.note && <p className="truncate text-xs text-slate">{d.note}</p>}
                        {d.status === "Needs clarification" && d.note && (
                          <p className="text-xs text-amber">Finance: {d.note}</p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <span className="font-mono text-sm text-navy">{formatNaira(d.amount)}</span>
                        <StatusPill
                          label={d.status}
                          tone={
                            d.status === "Pending"
                              ? "warn"
                              : d.status === "Rejected"
                                ? "bad"
                                : "neutral"
                          }
                        />
                      </div>
                    </li>
                  ))}
              </ul>
            </div>
          )}
        </section>
      </Reveal>

      <Reveal delay={120}>
        <section className="space-y-4">
          <SectionHeading title="Payment history" subtitle="Every receipt issued on this account." />
          {child.payments.length === 0 ? (
            <EmptyState
              title="No payments yet"
              body="When you make your first payment, the receipt and reference number will appear here."
              action={
                <Button
                  className="rounded-xl bg-navy text-parchment hover:bg-navy-soft"
                  onClick={() => setPayOpen(true)}
                >
                  Make a payment
                </Button>
              }
            />
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate/15 bg-white card-elevate">
              <ul className="divide-y divide-slate/12">
                {child.payments.map((p) => (
                  <li
                    key={p.id}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-navy">{p.description}</p>
                      <p className="truncate font-mono text-xs text-slate">
                        {p.reference} · {p.date} · {p.method}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="font-mono text-sm text-emerald">{formatNaira(p.amount)}</span>
                      <StatusPill label={p.status} tone={p.status === "Successful" ? "good" : "warn"} />
                      {p.status === "Successful" && (
                        <Link
                          to="/receipt/$paymentId"
                          params={{ paymentId: p.id }}
                          className="flex items-center gap-1 rounded-lg border border-slate/20 px-2 py-1 text-xs text-navy transition-colors hover:bg-slate/5"
                        >
                          <Download className="h-3 w-3" /> Receipt
                        </Link>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </Reveal>

      <PaymentFlow child={child} open={payOpen} onOpenChange={setPayOpen} />
    </div>
  );
}
