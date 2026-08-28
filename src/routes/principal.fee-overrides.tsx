import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { Check, X, ShieldQuestion } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, Pill, Money } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { FEE_OVERRIDE_REQUESTS, type FeeOverrideRequest } from "@/lib/mock/principal";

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
  const [requests, setRequests] = useState<FeeOverrideRequest[]>(FEE_OVERRIDE_REQUESTS);
  const [reasons, setReasons] = useState<Record<string, string>>({});

  const pending = requests.filter((r) => r.status === "Pending");
  const decided = requests.filter((r) => r.status !== "Pending");

  function approve(id: string) {
    setRequests((prev) => prev.map((r) => (r.id === id ? { ...r, status: "Approved" } : r)));
    toast.success("Override approved");
  }

  function decline(id: string) {
    const reason = reasons[id]?.trim();
    if (!reason) {
      toast.error("A decision reason is required to decline");
      return;
    }
    setRequests((prev) => prev.map((r) => (r.id === id ? { ...r, status: "Declined", decisionReason: reason } : r)));
    toast("Override declined");
  }

  return (
    <div>
      <PageHeader title="Fee Overrides" description="Review requests from finance staff to adjust a pupil's fee." />

      <SectionCard title="Pending requests">
        {pending.length === 0 ? (
          <EmptyState icon={ShieldQuestion} title="No pending overrides" description="Requests from finance staff will appear here for your decision." />
        ) : (
          <div className="space-y-4">
            {pending.map((r) => (
              <div key={r.id} className="rounded-xl border border-hairline p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-medium">{r.pupil} · {r.className}</div>
                    <div className="text-xs text-muted-foreground">Requested by {r.requestedBy}</div>
                  </div>
                  <div className="flex items-center gap-3 text-sm">
                    <span className="text-muted-foreground">Current <Money value={r.currentFee} /></span>
                    <span>→</span>
                    <span className="font-semibold text-gold"><Money value={r.requestedFee} /></span>
                  </div>
                </div>
                <p className="mt-2 text-sm text-muted-foreground">{r.reason}</p>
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
            ))}
          </div>
        )}
      </SectionCard>

      <div className="mt-6">
        <SectionCard title="Decision history">
          {decided.length === 0 ? (
            <EmptyState icon={Check} title="No decisions yet" description="Approved and declined requests will be recorded here." />
          ) : (
            <div className="space-y-3">
              {decided.map((r) => (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-hairline px-3.5 py-3">
                  <div>
                    <div className="text-sm font-medium">{r.pupil} · {r.className}</div>
                    {r.decisionReason ? <div className="text-xs text-muted-foreground">{r.decisionReason}</div> : null}
                  </div>
                  <Pill tone={r.status === "Approved" ? "emerald" : "danger"}>{r.status}</Pill>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
