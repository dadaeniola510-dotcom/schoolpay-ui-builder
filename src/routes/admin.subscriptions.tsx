import { createFileRoute } from "@tanstack/react-router";
import { Wallet, CheckCircle2 } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, Money } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { useSchools, useSchoolPayments } from "@/lib/supabase-data";
import { koboToNaira, formatDate } from "@/lib/dashboard-utils";
import { useState } from "react";
import { toast } from "sonner";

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
  const { data: schools, loading } = useSchools();
  const { data: payments } = useSchoolPayments(null);
  const [confirmedIds, setConfirmedIds] = useState<Set<string>>(new Set());

  const schoolMap = new Map((schools ?? []).map((s) => [s.id, s]));
  const allPayments = payments ?? [];

  const pending = allPayments.filter((p) => p.status === "pending" && !confirmedIds.has(p.id));
  const confirmed = allPayments.filter(
    (p) => p.status === "success" || confirmedIds.has(p.id),
  );

  function confirmPayment(id: string, schoolName: string) {
    setConfirmedIds((prev) => new Set(prev).add(id));
    toast.success(`Payment confirmed for ${schoolName}.`);
  }

  return (
    <div>
      <PageHeader
        title="Subscription Payments"
        description="Confirm manual bank transfers reported by schools before their plan activates."
      />

      <div className="space-y-6">
        <SectionCard title={`Pending confirmation (${pending.length})`}>
          {loading ? (
            <p className="py-6 text-sm text-muted-foreground">Loading payments…</p>
          ) : pending.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title="No payments waiting"
              description="When a school reports a manual bank transfer, it will show up here for confirmation."
            />
          ) : (
            <div className="space-y-3">
              {pending.map((p) => {
                const school = schoolMap.get(p.school_id);
                return (
                  <div
                    key={p.id}
                    className="flex flex-col gap-3 rounded-xl border border-hairline p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="text-sm font-medium">{school?.name ?? "Unknown school"}</p>
                      <p className="text-xs text-muted-foreground">
                        {p.channel ?? "—"} · {p.paid_at ? formatDate(p.paid_at.slice(0, 10)) : "—"}
                      </p>
                      <p className="numeric mt-1 text-xs text-muted-foreground">Ref: {p.reference ?? "—"}</p>
                    </div>
                    <div className="flex items-center gap-3 sm:flex-col sm:items-end">
                      <Money value={koboToNaira(p.amount_kobo)} className="text-base font-semibold" />
                      <Button size="sm" onClick={() => confirmPayment(p.id, school?.name ?? "school")}>
                        Confirm payment
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>

        <SectionCard title={`Confirmed (${confirmed.length})`}>
          {confirmed.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="Nothing confirmed yet"
              description="Confirmed payments will be listed here."
            />
          ) : (
            <ul className="divide-y divide-hairline">
              {confirmed.map((p) => {
                const school = schoolMap.get(p.school_id);
                return (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="flex items-center gap-2.5">
                      <CheckCircle2 className="size-4 text-emerald" />
                      <div>
                        <p className="text-sm">{school?.name ?? "Unknown school"}</p>
                        <p className="numeric text-xs text-muted-foreground">
                          Ref: {p.reference ?? "—"} · {p.paid_at ? formatDate(p.paid_at.slice(0, 10)) : "—"}
                        </p>
                      </div>
                    </div>
                    <Money value={koboToNaira(p.amount_kobo)} />
                  </li>
                );
              })}
            </ul>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
