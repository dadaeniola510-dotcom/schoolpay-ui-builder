import { useEffect, useMemo, useState } from "react";
import { Flag, Search } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useFlaggedReversals, useSchools, type PaymentReversalRow } from "@/lib/supabase-data";
import {
  getPaymentSettingsServer,
  saveTransferSettingsServer,
  type TransferSettings,
} from "@/lib/platform-payments.server";
import { formatDateTime, koboToNaira, naira } from "@/lib/dashboard-utils";
import { Chip, EmptyState, Panel, SectionHeader } from "./shared";

const th = "px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground";
const td = "px-4 py-3 text-sm text-foreground align-middle";

/* ----------------------------- Flagged reversals ----------------------------- */

export function FlaggedReversals() {
  const { data: reversals, loading } = useFlaggedReversals();
  const { data: schools } = useSchools();
  const [query, setQuery] = useState("");
  const names = useMemo(() => new Map((schools ?? []).map((s) => [s.id, s.name])), [schools]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = reversals ?? [];
    if (!q) return rows;
    return rows.filter((r: PaymentReversalRow) =>
      `${r.reason ?? ""} ${r.review_note ?? ""} ${names.get(r.school_id) ?? ""}`.toLowerCase().includes(q),
    );
  }, [reversals, query, names]);

  return (
    <div className="animate-load-in">
      <SectionHeader
        title="Flagged Reversals"
        description="Payment reversals that need a manual look, usually where the fee credit was already used."
      />
      <Panel className="overflow-hidden">
        <div className="border-b border-border p-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search reason, school or note" className="pl-9" />
          </div>
        </div>
        {loading ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">Loading…</p>
        ) : filtered.length === 0 ? (
          <EmptyState title="Nothing flagged" body="Reversals that can't be applied automatically will appear here for review." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px]">
              <thead>
                <tr>
                  <th className={th}>Reversed</th>
                  <th className={th}>School</th>
                  <th className={th}>Reason</th>
                  <th className={th}>Applied back</th>
                  <th className={th}>Credit back</th>
                  <th className={th}>Note</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id} className="border-t border-border/70">
                    <td className={`${td} num whitespace-nowrap`}>{formatDateTime(r.reversed_at)}</td>
                    <td className={`${td} font-medium`}>{names.get(r.school_id) ?? "—"}</td>
                    <td className={td}>{r.reason}</td>
                    <td className={`${td} num`}>{naira(koboToNaira(r.applied_reversed_kobo))}</td>
                    <td className={`${td} num`}>{naira(koboToNaira(r.credit_reversed_kobo))}</td>
                    <td className={`${td} text-muted-foreground`}>{r.review_note ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
        <Flag className="size-3.5" /> The original payment is always kept. These entries only record the reversal.
      </p>
    </div>
  );
}

/* ------------------------------ Payment settings ------------------------------ */

const EMPTY: TransferSettings = { enabled: false, bankName: "", accountNumber: "", accountName: "", instructions: "" };

export function PaymentSettings() {
  const { data: schools, loading } = useSchools();
  const [settings, setSettings] = useState<TransferSettings>(EMPTY);
  const [paystack, setPaystack] = useState<{ configured: boolean; mode: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getPaymentSettingsServer()
      .then((r) => {
        if (r.ok) {
          setSettings(r.settings);
          setPaystack({ configured: r.paystackConfigured, mode: r.paystackMode });
        }
      })
      .catch(() => toast.error("Could not load payment settings."));
  }, []);

  async function save() {
    setSaving(true);
    const r = await saveTransferSettingsServer({ data: settings });
    setSaving(false);
    if (!r.ok) return toast.error(r.error);
    toast.success("Payment settings saved");
  }

  return (
    <div className="animate-load-in space-y-6">
      <SectionHeader title="Payment Settings" description="How schools pay SchoolPay Lite, and where school fees settle." />

      <Panel className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-display text-lg font-semibold">Paystack</p>
            <p className="mt-1 text-sm text-muted-foreground">
              The main way schools pay the licence and parents pay fees. Keys are kept on the server and never shown here.
            </p>
          </div>
          {paystack ? (
            <Chip tone={paystack.configured ? "emerald" : "gold"}>
              {paystack.configured ? `Connected · ${paystack.mode} mode` : "Not configured"}
            </Chip>
          ) : null}
        </div>
      </Panel>

      <Panel className="p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-display text-lg font-semibold">Bank transfer (optional)</p>
            <p className="mt-1 text-sm text-muted-foreground">
              When on, schools can choose to pay the licence by bank transfer. You confirm each transfer under Subscriptions.
              When off, schools only see Paystack.
            </p>
          </div>
          <label className="flex shrink-0 items-center gap-2 text-sm">
            <Switch checked={settings.enabled} onCheckedChange={(v) => setSettings({ ...settings, enabled: v })} />
            {settings.enabled ? "On" : "Off"}
          </label>
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="ps-bank">Bank name</Label>
            <Input id="ps-bank" value={settings.bankName} onChange={(e) => setSettings({ ...settings, bankName: e.target.value })} placeholder="e.g. GTBank" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ps-num">Account number</Label>
            <Input id="ps-num" inputMode="numeric" maxLength={10} value={settings.accountNumber} onChange={(e) => setSettings({ ...settings, accountNumber: e.target.value.replace(/\D/g, "") })} placeholder="10 digits" />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="ps-name">Account name</Label>
            <Input id="ps-name" value={settings.accountName} onChange={(e) => setSettings({ ...settings, accountName: e.target.value })} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="ps-ins">Note to schools (optional)</Label>
            <Textarea id="ps-ins" value={settings.instructions} onChange={(e) => setSettings({ ...settings, instructions: e.target.value })} placeholder="e.g. Use the reference shown after you tap “I have paid”." className="min-h-20" />
          </div>
        </div>
        <Button className="mt-5 bg-brass-gold text-accent-foreground hover:bg-brass-gold/90" onClick={save} disabled={saving}>
          {saving ? "Saving…" : "Save settings"}
        </Button>
      </Panel>

      <Panel className="overflow-hidden">
        <div className="border-b border-border px-5 py-4">
          <p className="font-display text-lg font-semibold">School settlement accounts</p>
          <p className="mt-1 text-sm text-muted-foreground">Where each school's Paystack fee collections are paid out.</p>
        </div>
        {loading ? (
          <p className="px-5 py-6 text-sm text-muted-foreground">Loading…</p>
        ) : !schools || schools.length === 0 ? (
          <EmptyState title="No schools yet" body="Schools that set up settlement will appear here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px]">
              <thead>
                <tr>
                  <th className={th}>School</th>
                  <th className={th}>Bank</th>
                  <th className={th}>Account</th>
                  <th className={th}>Status</th>
                </tr>
              </thead>
              <tbody>
                {schools.map((s) => (
                  <tr key={s.id} className="border-t border-border/70">
                    <td className={`${td} font-medium`}>{s.name}</td>
                    <td className={`${td} text-muted-foreground`}>{s.settlement_bank || "—"}</td>
                    <td className={`${td} num text-muted-foreground`}>{s.account_number ? `••••${s.account_number.slice(-4)}` : "—"}</td>
                    <td className={td}>
                      <Chip tone={s.paystack_subaccount_code ? "emerald" : "gold"}>{s.paystack_subaccount_code ? "Ready" : "Not set up"}</Chip>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
