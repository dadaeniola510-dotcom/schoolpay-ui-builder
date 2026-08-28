import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Wallet, FileImage, CheckCircle2 } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, Money } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  pendingPaymentsSeed,
  confirmedTodaySeed,
  type PendingPayment,
  type ConfirmedPayment,
} from "@/lib/mock/admin";

export const Route = createFileRoute("/admin/subscriptions")({
  component: AdminSubscriptions,
  head: () => ({
    meta: [
      { title: "Subscription Payments — SchoolPay Lite Admin" },
      { name: "description", content: "Confirm manual bank transfer subscription payments from schools." },
      { property: "og:title", content: "Subscription Payments — SchoolPay Lite Admin" },
      { property: "og:description", content: "Confirm manual bank transfer subscription payments from schools." },
    ],
  }),
});

function AdminSubscriptions() {
  const [pending, setPending] = useState<PendingPayment[]>(pendingPaymentsSeed);
  const [confirmed, setConfirmed] = useState<ConfirmedPayment[]>(confirmedTodaySeed);
  const [cleared, setCleared] = useState(false);

  function confirm(p: PendingPayment) {
    setPending((prev) => prev.filter((x) => x.id !== p.id));
    setConfirmed((prev) => [
      { ...p, confirmedAt: new Date().toLocaleTimeString("en-NG", { hour: "numeric", minute: "2-digit" }) },
      ...prev,
    ]);
    toast.success(`Payment from ${p.school} confirmed.`);
  }

  const visiblePending = cleared ? [] : pending;

  return (
    <div>
      <PageHeader
        title="Subscription Payments"
        description="Confirm manual bank transfers reported by schools before their plan activates."
        actions={
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <Switch checked={cleared} onCheckedChange={setCleared} />
            Clear data
          </label>
        }
      />

      <div className="space-y-6">
        <SectionCard title={`Pending confirmation (${visiblePending.length})`}>
          {visiblePending.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title="No payments waiting"
              description="When a school reports a manual bank transfer, it will show up here for confirmation."
            />
          ) : (
            <div className="space-y-3">
              {visiblePending.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-col gap-3 rounded-xl border border-hairline p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-3">
                    <span className="rounded-lg bg-gold-soft p-2">
                      <FileImage className="size-4 text-gold" />
                    </span>
                    <div>
                      <p className="text-sm font-medium">{p.school}</p>
                      <p className="text-xs text-muted-foreground">
                        {p.plan} plan · {p.bank} · {p.date}
                      </p>
                      <p className="numeric mt-1 text-xs text-muted-foreground">Ref: {p.reference}</p>
                      <p className="mt-0.5 text-xs italic text-muted-foreground">{p.proof}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 sm:flex-col sm:items-end">
                    <Money value={p.amount} className="text-base font-semibold" />
                    <Button size="sm" onClick={() => confirm(p)}>
                      Confirm payment
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard title={`Confirmed today (${confirmed.length})`}>
          {confirmed.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="Nothing confirmed yet today"
              description="Confirmed payments will be listed here with the time they were verified."
            />
          ) : (
            <ul className="divide-y divide-hairline">
              {confirmed.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="size-4 text-emerald" />
                    <div>
                      <p className="text-sm">
                        {p.school} <span className="text-muted-foreground">— {p.plan} plan</span>
                      </p>
                      <p className="numeric text-xs text-muted-foreground">
                        Ref: {p.reference} · Confirmed {p.confirmedAt}
                      </p>
                    </div>
                  </div>
                  <Money value={p.amount} />
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
