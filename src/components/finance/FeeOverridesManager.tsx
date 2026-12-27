/**
 * Fee overrides — finance staff (or owner) request a change to one pupil's term fee; the owner or
 * principal approves or declines it. Approval updates the pupil's invoice.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Check, Loader2, Plus, ShieldQuestion, X } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, Pill } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/auth-context";
import {
  decideFeeOverrideServer,
  listFeeOverridesServer,
  requestFeeOverrideServer,
  type OverrideItem,
} from "@/lib/fee-overrides.server";

const naira = (kobo: number | null) => (kobo == null ? "—" : `₦${Math.round(kobo / 100).toLocaleString("en-NG")}`);

export function FeeOverridesManager() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const [items, setItems] = useState<OverrideItem[]>([]);
  const [pupils, setPupils] = useState<{ id: string; name: string; className: string | null; totalKobo: number | null }[]>([]);
  const [canDecide, setCanDecide] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [pupilId, setPupilId] = useState("");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!schoolId) return;
    const r = await listFeeOverridesServer({ data: { schoolId } });
    if (!r.ok) {
      setLoadError(r.error);
    } else {
      setLoadError(null);
      setItems(r.items);
      setPupils(r.pupils);
      setCanDecide(r.canDecide);
    }
    setLoading(false);
  }, [schoolId]);
  useEffect(() => {
    load();
  }, [load]);

  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return pupils.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 6);
  }, [search, pupils]);
  const chosen = pupils.find((p) => p.id === pupilId);

  async function submit() {
    if (!schoolId || !chosen) return toast.error("Choose a pupil first.");
    setSaving(true);
    const r = await requestFeeOverrideServer({ data: { schoolId, pupilId: chosen.id, newTotalNaira: Number(amount), reason } });
    setSaving(false);
    if (!r.ok) return toast.error(r.error);
    toast.success(canDecide ? "Request saved. Approve it below." : "Request sent for approval.");
    setShowForm(false);
    setPupilId("");
    setSearch("");
    setAmount("");
    setReason("");
    load();
  }

  async function decide(id: string, decision: "approve" | "decline") {
    if (!schoolId) return;
    setBusy(id);
    const r = await decideFeeOverrideServer({ data: { schoolId, id, decision, note: notes[id] ?? "" } });
    setBusy(null);
    if (!r.ok) return toast.error(r.error);
    toast.success(decision === "approve" ? "Approved. The invoice has been updated." : "Request declined.");
    load();
  }

  const pending = items.filter((i) => i.status === "pending");
  const history = items.filter((i) => i.status !== "pending");

  return (
    <div>
      <PageHeader
        title="Fee Overrides"
        description="Change one pupil's fee for the term, for example a scholarship or a family discount. Every change is recorded."
        actions={
          <Button size="sm" onClick={() => setShowForm((v) => !v)}>
            <Plus className="mr-1 size-3.5" /> New request
          </Button>
        }
      />

      {showForm && (
        <div className="mb-6">
          <SectionCard title="New fee change" description="This changes the pupil's current invoice once it is approved.">
            <div className="grid gap-4">
              <div>
                <label className="text-sm font-medium">Pupil</label>
                {chosen ? (
                  <div className="mt-1.5 flex items-center justify-between rounded-lg border border-hairline bg-secondary/40 px-3 py-2.5 text-sm">
                    <span>
                      <span className="font-medium">{chosen.name}</span>
                      <span className="text-muted-foreground"> · {chosen.className ?? "No class"} · current fee {naira(chosen.totalKobo)}</span>
                    </span>
                    <button type="button" onClick={() => setPupilId("")} aria-label="Change pupil"><X className="size-4" /></button>
                  </div>
                ) : (
                  <div className="relative">
                    <Input className="mt-1.5" placeholder="Type the pupil's name" value={search} onChange={(e) => setSearch(e.target.value)} />
                    {matches.length > 0 && (
                      <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-lg border border-hairline bg-card shadow-card">
                        {matches.map((p) => (
                          <li key={p.id}>
                            <button type="button" className="flex w-full items-center justify-between px-3 py-2.5 text-left text-sm hover:bg-secondary" onClick={() => setPupilId(p.id)}>
                              <span>{p.name}</span>
                              <span className="text-xs text-muted-foreground">{p.className ?? ""} · {naira(p.totalKobo)}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
              <div>
                <label className="text-sm font-medium" htmlFor="fo-amount">New total fee for the term (₦)</label>
                <Input id="fo-amount" className="mt-1.5" type="number" inputMode="numeric" min={0} placeholder="e.g. 45000" value={amount} onChange={(e) => setAmount(e.target.value)} />
                <p className="mt-1 text-xs text-muted-foreground">This is the full amount the family will owe, not the discount.</p>
              </div>
              <div>
                <label className="text-sm font-medium" htmlFor="fo-reason">Reason</label>
                <Textarea id="fo-reason" className="mt-1.5" rows={3} placeholder="e.g. Staff child discount approved by the proprietor" value={reason} onChange={(e) => setReason(e.target.value)} />
              </div>
              <div className="flex gap-2">
                <Button onClick={submit} disabled={saving}>{saving ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null}Send request</Button>
                <Button variant="outline" onClick={() => setShowForm(false)} disabled={saving}>Cancel</Button>
              </div>
            </div>
          </SectionCard>
        </div>
      )}

      <SectionCard title="Waiting for a decision">
        {loading ? (
          <p className="py-6 text-sm text-muted-foreground">Loading…</p>
        ) : loadError ? (
          <p role="alert" className="py-4 text-sm text-destructive">{loadError}</p>
        ) : pending.length === 0 ? (
          <EmptyState icon={ShieldQuestion} title="Nothing waiting" description="New requests appear here until the owner or principal decides." />
        ) : (
          <div className="space-y-4">
            {pending.map((r) => (
              <div key={r.id} className="rounded-xl border border-hairline p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium">{r.pupilName}</p>
                    <p className="text-xs text-muted-foreground">{r.className ?? "No class"} · paid so far {naira(r.paidKobo)}</p>
                  </div>
                  <p className="text-sm">
                    <span className="text-muted-foreground">{naira(r.previousTotalKobo)}</span> → <span className="font-semibold">{naira(r.newTotalKobo)}</span>
                  </p>
                </div>
                {r.reason ? <p className="mt-2 text-sm text-muted-foreground">{r.reason}</p> : null}
                {canDecide ? (
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                    <Textarea placeholder="Note (required to decline)" className="min-h-9 flex-1" value={notes[r.id] ?? ""} onChange={(e) => setNotes((p) => ({ ...p, [r.id]: e.target.value }))} />
                    <div className="flex gap-2">
                      <Button size="sm" disabled={busy === r.id} onClick={() => decide(r.id, "approve")}><Check className="mr-1 size-3.5" /> Approve</Button>
                      <Button size="sm" variant="outline" disabled={busy === r.id} onClick={() => decide(r.id, "decline")}><X className="mr-1 size-3.5" /> Decline</Button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-muted-foreground">Waiting for the owner or principal to decide.</p>
                )}
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <div className="mt-6">
        <SectionCard title="Decision history">
          {history.length === 0 ? (
            <EmptyState icon={Check} title="No decisions yet" description="Approved and declined requests are kept here." />
          ) : (
            <div className="space-y-3">
              {history.map((r) => (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-hairline px-3.5 py-3">
                  <div>
                    <div className="text-sm font-medium">{r.pupilName} <span className="font-normal text-muted-foreground">· {naira(r.previousTotalKobo)} → {naira(r.newTotalKobo)}</span></div>
                    {r.decisionNote ? <div className="text-xs text-muted-foreground">{r.decisionNote}</div> : null}
                  </div>
                  <Pill tone={r.status === "approved" ? "emerald" : "danger"}>{r.status === "approved" ? "Approved" : "Declined"}</Pill>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
