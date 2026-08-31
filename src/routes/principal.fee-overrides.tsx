import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { Check, X, ShieldQuestion } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, Pill, Money } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/auth-context";
import { useFeeOverrides, useSchoolPupils, useInvoices } from "@/lib/supabase-data";
import { koboToNaira } from "@/lib/dashboard-utils";
import { useState } from "react";

export const Route = createFileRoute("/principal/fee-overrides")({
  head: () => ({
    meta: [
      { title: "Fee Overrides — SchoolPay Lite" },
      { name: "description", content: "Approve or decline requested fee adjustments for individual pupils." },
      { property: "og:title", content: "Fee Overrides — SchoolPay Lite" },
      { property: "og:description", content: "Approve or decline requested fee adjustments for individual pupils." },
    ],
  }),
  component: FeeOverridesPage,
});

function FeeOverridesPage() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: overrides, loading } = useFeeOverrides(schoolId);
  const { data: pupils } = useSchoolPupils(schoolId);
  const { data: invoices } = useInvoices(schoolId);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [decided, setDecided] = useState<Record<string, "Approved" | "Declined">>({});

  const overrideList = overrides ?? [];
  const pupilMap = new Map((pupils ?? []).map((p) => [p.id, p]));
  const invoiceMap = new Map((invoices ?? []).map((i) => [i.pupil_id, i]));

  const pending = overrideList.filter((o) => !decided[o.id]);
  const decidedList = overrideList.filter((o) => decided[o.id]);

  function approve(id: string) {
    setDecided((prev) => ({ ...prev, [id]: "Approved" }));
    toast.success("Override approved");
  }
  function decline(id: string) {
    const reason = reasons[id]?.trim();
    if (!reason) {
      toast.error("A decision reason is required to decline");
      return;
    }
    setDecided((prev) => ({ ...prev, [id]: "Declined" }));
    toast("Override declined");
  }

  return (
    <div>
      <PageHeader title="Fee Overrides" description="Review requests from finance staff to adjust a pupil's fee." />

      <SectionCard title="Pending requests">
        {loading ? (
          <p className="py-6 text-sm text-muted-foreground">Loading…</p>
        ) : pending.length === 0 ? (
          <EmptyState icon={ShieldQuestion} title="No pending overrides" description="Requests from finance staff will appear here for your decision." />
        ) : (
          <div className="space-y-4">
            {pending.map((r) => {
              const pupil = r.pupil_id ? pupilMap.get(r.pupil_id) : null;
              const inv = r.pupil_id ? invoiceMap.get(r.pupil_id) : null;
              const pupilName = pupil ? [pupil.first_name, pupil.last_name].filter(Boolean).join(" ") : "—";
              const currentFee = inv ? koboToNaira(inv.total_kobo) : 0;
              return (
                <div key={r.id} className="rounded-xl border border-hairline p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-medium">{pupilName}</div>
                    </div>
                    <div className="flex items-center gap-3 text-sm">
                      <span className="text-muted-foreground">Current <Money value={currentFee} /></span>
                      <span>→</span>
                      <span className="font-semibold text-gold"><Money value={koboToNaira(r.amount_kobo)} /></span>
                    </div>
                  </div>
                  {r.reason ? <p className="mt-2 text-sm text-muted-foreground">{r.reason}</p> : null}
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                    <Textarea
                      placeholder="Decision reason (required to decline)"
                      className="min-h-9 flex-1"
                      value={reasons[r.id] ?? ""}
                      onChange={(e) => setReasons((prev) => ({ ...prev, [r.id]: e.target.value }))}
                    />
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => approve(r.id)}>
                        <Check className="mr-1 size-3.5" /> Approve
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => decline(r.id)}>
                        <X className="mr-1 size-3.5" /> Decline
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

      <div className="mt-6">
        <SectionCard title="Decision history">
          {decidedList.length === 0 ? (
            <EmptyState icon={Check} title="No decisions yet" description="Approved and declined requests will be recorded here." />
          ) : (
            <div className="space-y-3">
              {decidedList.map((r) => {
                const pupil = r.pupil_id ? pupilMap.get(r.pupil_id) : null;
                const pupilName = pupil ? [pupil.first_name, pupil.last_name].filter(Boolean).join(" ") : "—";
                return (
                  <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-hairline px-3.5 py-3">
                    <div>
                      <div className="text-sm font-medium">{pupilName}</div>
                      {reasons[r.id] ? <div className="text-xs text-muted-foreground">{reasons[r.id]}</div> : null}
                    </div>
                    <Pill tone={decided[r.id] === "Approved" ? "emerald" : "danger"}>{decided[r.id]}</Pill>
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
