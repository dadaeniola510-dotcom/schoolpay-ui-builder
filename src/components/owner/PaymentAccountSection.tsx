/**
 * Owner → School Payment Account section.
 *
 * Connects the school's bank account to Paystack as a subaccount (so fee
 * payments settle to the school). Every button performs a real server action;
 * connection status reflects the actual Paystack subaccount.
 */
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, Building2, Plug, CheckCircle2, XCircle, ShieldCheck, RefreshCw } from "lucide-react";

import { SectionCard, Pill } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  listPaystackBanksServer,
  getSchoolPaymentAccountServer,
  connectSchoolPaymentAccountServer,
  resolveBankAccountServer,
  testPaystackSubaccountServer,
  disconnectSchoolPaymentAccountServer,
  type PaymentAccountStatus,
  type Bank,
} from "@/lib/payment-account.server";

export function PaymentAccountSection({ schoolId, businessName, onChanged }: { schoolId: string; businessName?: string | null; onChanged?: () => void }) {
  const [status, setStatus] = useState<PaymentAccountStatus | null>(null);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [loading, setLoading] = useState(true);

  const [bizName, setBizName] = useState(businessName ?? "");
  const [bankCode, setBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [resolved, setResolved] = useState<{ name: string | null; note?: string; error?: string } | null>(null);
  const [resolving, setResolving] = useState(false);

  async function reload() {
    setLoading(true);
    const [s, b] = await Promise.all([
      getSchoolPaymentAccountServer({ data: { schoolId } }),
      listPaystackBanksServer({ data: undefined }),
    ]);
    setLoading(false);
    if (s.ok) setStatus(s.status);
    else toast.error(s.error);
    if (b.ok) setBanks(b.banks);
  }

  useEffect(() => { reload(); /* eslint-disable-next-line */ }, [schoolId]);

  // Show the real name on the bank account as soon as bank and number are filled in.
  useEffect(() => {
    setResolved(null);
    if (!bankCode || !/^\d{10}$/.test(accountNumber)) return;
    let alive = true;
    setResolving(true);
    resolveBankAccountServer({ data: { schoolId, bankCode, accountNumber } }).then((r) => {
      if (!alive) return;
      setResolving(false);
      setResolved(r.ok ? { name: r.accountName, note: r.note } : { name: null, error: r.error });
    });
    return () => { alive = false; };
  }, [bankCode, accountNumber, schoolId]);

  async function connect() {
    if (!bizName.trim()) return void toast.error("Business name is required.");
    if (!bankCode) return void toast.error("Select a settlement bank.");
    if (!/^\d{10}$/.test(accountNumber)) return void toast.error("Enter a valid 10-digit account number.");
    setBusy(true);
    const bank = banks.find((b) => b.code === bankCode);
    const r = await connectSchoolPaymentAccountServer({
      data: { schoolId, businessName: bizName.trim(), bankCode, bankName: bank?.name ?? bankCode, accountNumber },
    });
    setBusy(false);
    if (!r.ok) return void toast.error(r.error);
    toast.success("Paystack subaccount connected");
    reload();
    onChanged?.();
  }

  async function test() {
    setTesting(true);
    const r = await testPaystackSubaccountServer({ data: { schoolId } });
    setTesting(false);
    if (!r.ok) return void toast.error(r.error);
    toast.success("Paystack subaccount verified");
    reload();
  }

  async function disconnect() {
    setBusy(true);
    const r = await disconnectSchoolPaymentAccountServer({ data: { schoolId } });
    setBusy(false);
    if (!r.ok) return void toast.error(r.error);
    toast.success("Payment account disconnected");
    reload();
    onChanged?.();
  }

  const connected = status?.connected;

  return (
    <SectionCard
      title="School Payment Account"
      description="Connect the school's bank account to Paystack so fee payments settle correctly."
      actions={loading ? <Pill tone="slate">Loading…</Pill> : connected ? <Pill tone="emerald"><CheckCircle2 className="size-3" /> Connected</Pill> : <Pill tone="danger"><XCircle className="size-3" /> Not connected</Pill>}
    >
      {loading ? (
        <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading account status…</div>
      ) : (
        <div className="space-y-5">
          {connected && status ? (
            <div className="grid gap-3 rounded-lg border border-hairline bg-secondary/40 p-4 sm:grid-cols-2">
              <div><p className="text-xs uppercase tracking-wide text-muted-foreground">Business name</p><p className="mt-0.5 text-sm font-medium">{status.businessName ?? "—"}</p></div>
              <div><p className="text-xs uppercase tracking-wide text-muted-foreground">Account number</p><p className="mt-0.5 text-sm font-medium numeric">{status.accountNumber ?? "—"}</p></div>
              <div><p className="text-xs uppercase tracking-wide text-muted-foreground">Settlement bank</p><p className="mt-0.5 text-sm font-medium">{status.settlementBank ?? "—"}</p></div>
              <div><p className="text-xs uppercase tracking-wide text-muted-foreground">Subaccount code</p><p className="mt-0.5 text-sm font-medium numeric">{status.subaccountCode ?? "—"}</p></div>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Business / School name</Label>
              <Input value={bizName} onChange={(e) => setBizName(e.target.value)} placeholder="Your school name" />
            </div>
            <div className="space-y-1.5">
              <Label>Account number</Label>
              <Input inputMode="numeric" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ""))} placeholder="10-digit account number" maxLength={10} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Settlement bank</Label>
              <Select value={bankCode} onValueChange={setBankCode}>
                <SelectTrigger><SelectValue placeholder="Select bank…" /></SelectTrigger>
                <SelectContent>
                  {banks.map((b) => <SelectItem key={b.code} value={b.code}>{b.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          {resolving ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Checking the account with the bank…</p>
          ) : resolved?.name ? (
            <p className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800"><CheckCircle2 className="size-4" /> Account name: <span className="font-semibold">{resolved.name}</span>. Check this is your school's account.</p>
          ) : resolved?.error ? (
            <p className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"><XCircle className="size-4" /> {resolved.error}</p>
          ) : resolved?.note ? (
            <p className="text-xs text-muted-foreground">{resolved.note}</p>
          ) : null}

          <div className="flex flex-wrap gap-2">
            {connected ? (
              <>
                <Button variant="outline" onClick={test} disabled={testing}>{testing ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : <ShieldCheck className="mr-1.5 size-4" />} Test Connection</Button>
                <Button onClick={connect} disabled={busy}>{busy ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : <RefreshCw className="mr-1.5 size-4" />} Update / Reconnect</Button>
                <ConfirmButton variant="destructive" onConfirm={disconnect} busy={busy} busyLabel="Disconnecting…" confirmLabel="Click again to disconnect">
                  <Plug className="mr-1.5 size-4" /> Disconnect
                </ConfirmButton>
              </>
            ) : (
              <Button onClick={connect} disabled={busy}>{busy ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : <Building2 className="mr-1.5 size-4" />} Connect Account</Button>
            )}
          </div>

          <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
            The bank checks the account name first. Then Paystack sets up your school payout account. Fee payments from parents are paid out to this account.
          </p>
        </div>
      )}
    </SectionCard>
  );
}
