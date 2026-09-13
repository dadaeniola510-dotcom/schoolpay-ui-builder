/**
 * Owner payment-methods settings — "Accept Paystack online payments" toggle
 * plus the school's manual-payment account details shown to parents when
 * Paystack is off. Owner-only writes (saveSchoolPaymentSettingsServer); the
 * existing Paystack subaccount connection (PaymentAccountSection) is separate.
 *
 * Never reveals the Paystack secret key; account_number is masked in the
 * read view.
 */
import { useEffect, useState } from "react";
import { Building2, Loader2, Save } from "lucide-react";
import { toast } from "sonner";

import { SectionCard, Pill } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/lib/auth-context";
import {
  getSchoolPaymentSettingsServer,
  saveSchoolPaymentSettingsServer,
} from "@/lib/payment-declarations.server";

export function PaymentMethodsSection({ schoolId }: { schoolId: string }) {
  const [acceptPaystack, setAcceptPaystack] = useState(true);
  const [paystackConnected, setPaystackConnected] = useState(false);
  const [bankName, setBankName] = useState("");
  const [accountName, setAccountName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [instructions, setInstructions] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await getSchoolPaymentSettingsServer({ data: { schoolId } });
      if (cancelled) return;
      if (!res.ok) {
        toast.error(res.error);
        setLoading(false);
        return;
      }
      setAcceptPaystack(res.settings.acceptPaystack);
      setPaystackConnected(res.settings.paystackConnected);
      setBankName(res.settings.bankName ?? "");
      setAccountName(res.settings.accountName ?? "");
      setInstructions(res.settings.paymentInstructions ?? "");
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [schoolId]);

  async function save() {
    const num = accountNumber.replace(/\D/g, "");
    if (num && num.length !== 10) {
      toast.error("Account number must be 10 digits.");
      return;
    }
    setSaving(true);
    const res = await saveSchoolPaymentSettingsServer({
      data: {
        schoolId,
        acceptPaystack,
        bankName: bankName.trim() || null,
        accountName: accountName.trim() || null,
        accountNumber: num || null,
        paymentInstructions: instructions.trim() || null,
      },
    });
    setSaving(false);
    if (!res.ok) toast.error(res.error);
    else toast.success("Payment settings saved.");
  }

  return (
    <SectionCard
      title="Payment methods"
      description="Choose how parents pay school fees."
    >
      {loading ? (
        <div className="flex items-center gap-2 py-6 text-sm text-slate">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex items-start justify-between gap-4 rounded-xl border border-slate/15 bg-white p-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-navy">Accept Paystack online payments</span>
                {paystackConnected ? (
                  <Pill tone="emerald">Connected</Pill>
                ) : (
                  <Pill tone="gold">Not connected</Pill>
                )}
              </div>
              <p className="text-xs text-slate">
                {acceptPaystack
                  ? "Parents pay online via Paystack using your connected settlement account."
                  : "Parents will use your school's configured payment instructions and submit payments for Finance approval."}
              </p>
            </div>
            <Switch checked={acceptPaystack} onCheckedChange={setAcceptPaystack} />
          </div>

          {acceptPaystack && (
            <div className="rounded-xl bg-slate/5 p-3 text-xs text-slate">
              Paystack status:{" "}
              {paystackConnected
                ? "settlement account connected. Online payments are active."
                : "no settlement account connected yet — connect one below before parents can pay online."}
            </div>
          )}

          {!acceptPaystack && (
            <div className="space-y-4 rounded-xl border border-slate/15 bg-white p-4">
              <div className="flex items-center gap-2 text-sm font-medium text-navy">
                <Building2 className="h-4 w-4" /> Manual payment account details
              </div>
              <p className="text-xs text-slate">
                These details are shown to parents so they can pay directly and submit a payment for Finance approval.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-navy">Bank name</Label>
                  <Input
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="e.g. First Bank of Nigeria"
                    className="border-slate/30 bg-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-navy">Account name</Label>
                  <Input
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    placeholder="Account holder name"
                    className="border-slate/30 bg-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-navy">Account number</Label>
                  <Input
                    inputMode="numeric"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value.replace(/[^0-9]/g, "").slice(0, 10))}
                    placeholder="10-digit account number"
                    className="border-slate/30 bg-white font-mono"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-navy">Payment instructions (optional)</Label>
                <Textarea
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="e.g. Use the account above for transfers. Include the student's name as the reference."
                  className="border-slate/30 bg-white"
                  rows={3}
                />
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <Button onClick={save} disabled={saving} className="rounded-xl bg-navy text-parchment hover:bg-navy-soft">
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              {saving ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </div>
      )}
    </SectionCard>
  );
}
