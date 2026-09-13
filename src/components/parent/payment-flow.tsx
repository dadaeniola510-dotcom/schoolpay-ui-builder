import { useEffect, useState } from "react";
import { CreditCard, Loader2, Shield, Banknote } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatNaira, type Child } from "@/lib/parent-mock";
import { useAuth } from "@/lib/auth-context";
import { initializeFeePayment } from "@/lib/paystack.server";
import {
  getSchoolPaymentMethodsForParentServer,
  submitPaymentDeclarationServer,
  type SchoolPaymentMethods,
} from "@/lib/payment-declarations.server";
import { useParent } from "./context";
import { VerifiedBadge } from "./primitives";

type Step = "amount" | "redirecting";
const MANUAL_METHODS = ["Bank transfer", "Cash", "Cheque", "POS"];

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export function PaymentFlow({
  child,
  open,
  onOpenChange,
}: {
  child: Child;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { paidFor, reloadChildren } = useParent();
  const { session } = useAuth();
  const outstanding = Math.max(0, child.fees.termTotal - paidFor(child));
  const minimum = Math.min(
    outstanding,
    Math.round((child.fees.termTotal * child.fees.minimumPaymentPercent) / 100),
  );

  const [methods, setMethods] = useState<SchoolPaymentMethods | null>(null);
  const [methodsLoading, setMethodsLoading] = useState(true);
  const [step, setStep] = useState<Step>("amount");
  const [amount, setAmount] = useState(String(outstanding));

  // Manual declaration fields
  const [payDate, setPayDate] = useState(todayIso());
  const [method, setMethod] = useState("Bank transfer");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [proofUrl, setProofUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (open) {
      setStep("amount");
      setAmount(String(outstanding));
      setPayDate(todayIso());
      setMethodsLoading(true);
      (async () => {
        const res = await getSchoolPaymentMethodsForParentServer({ data: { pupilId: child.id } });
        if (cancelled) return;
        if (res.ok) setMethods(res.methods);
        else setMethods({ acceptPaystack: true, paystackConnected: true, accountName: null, accountNumber: null, bankName: null, paymentInstructions: null });
        setMethodsLoading(false);
      })();
    }
    return () => {
      cancelled = true;
    };
  }, [open, outstanding, child.id]);

  const numericAmount = Number(amount || 0);
  const tooLow = numericAmount < minimum;
  const tooHigh = numericAmount > outstanding;
  const usePaystack = !!(methods && methods.acceptPaystack && methods.paystackConnected);

  async function payPaystack() {
    if (!session?.email || !session?.userId) {
      toast.error("Your account isn't fully set up.");
      return;
    }
    setStep("redirecting");
    const res = await initializeFeePayment({
      data: {
        pupilId: child.id,
        schoolId: child.schoolId ?? "",
        amountNaira: numericAmount,
        email: session.email,
        childName: child.name,
        paidBy: session.userId,
      },
    });
    if (!res.ok) {
      toast.error(res.error);
      setStep("amount");
      return;
    }
    window.location.href = res.authorizationUrl;
  }

  async function submitManual() {
    if (!session?.userId) {
      toast.error("Your account isn't fully set up.");
      return;
    }
    if (numericAmount <= 0) {
      toast.error("Enter an amount greater than zero.");
      return;
    }
    setSubmitting(true);
    const res = await submitPaymentDeclarationServer({
      data: {
        pupilId: child.id,
        amountNaira: numericAmount,
        paymentDate: payDate,
        method,
        reference: reference.trim() || null,
        note: note.trim() || null,
        proofUrl: proofUrl.trim() || null,
      },
    });
    setSubmitting(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Payment submitted — your school's finance team will review it.");
    reloadChildren();
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl border-slate/20 bg-parchment sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-xl text-navy">
            {step === "redirecting"
              ? "Redirecting to Paystack…"
              : `Pay school fees — ${child.name}`}
          </DialogTitle>
        </DialogHeader>

        {methodsLoading ? (
          <div className="flex items-center gap-2 py-10 text-sm text-slate">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading payment options…
          </div>
        ) : usePaystack ? (
          step === "amount" ? (
            <div className="space-y-5">
              <div className="rounded-xl bg-white p-4 card-elevate">
                <p className="text-xs uppercase tracking-wide text-slate">Outstanding balance</p>
                <p className="mt-1 font-mono text-2xl text-navy">{formatNaira(outstanding)}</p>
                <p className="mt-2 text-xs text-slate">
                  This school accepts part payment from{" "}
                  <span className="font-mono">{child.fees.minimumPaymentPercent}%</span> of the term
                  total — at least <span className="font-mono">{formatNaira(minimum)}</span>.
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="pay-amount" className="text-navy">
                  Amount to pay
                </Label>
                <Input
                  id="pay-amount"
                  inputMode="numeric"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ""))}
                  className="h-12 border-slate/30 bg-white font-mono text-lg text-navy"
                />
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-full border-slate/30 text-navy"
                    onClick={() => setAmount(String(minimum))}
                  >
                    Minimum {formatNaira(minimum)}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-full border-slate/30 text-navy"
                    onClick={() => setAmount(String(outstanding))}
                  >
                    Full balance
                  </Button>
                </div>
                {tooLow ? (
                  <p className="text-xs text-destructive">
                    Enter at least {formatNaira(minimum)} to meet the school's part-payment minimum.
                  </p>
                ) : null}
                {tooHigh ? (
                  <p className="text-xs text-destructive">
                    That is more than the outstanding balance of {formatNaira(outstanding)}.
                  </p>
                ) : null}
              </div>

              <div className="flex items-center gap-2 rounded-xl border border-slate/15 bg-white px-3 py-2.5">
                <Shield className="h-4 w-4 shrink-0 text-emerald" />
                <p className="text-xs text-slate">
                  You'll be redirected to Paystack's secure checkout to complete your payment.
                </p>
              </div>

              <Button
                className="h-12 w-full rounded-xl bg-navy text-parchment hover:bg-navy-soft"
                disabled={tooLow || tooHigh || numericAmount === 0}
                onClick={payPaystack}
              >
                <CreditCard className="mr-2 h-4 w-4" /> Pay {formatNaira(numericAmount)} with Paystack
              </Button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-4 py-12">
              <Loader2 className="h-8 w-8 animate-spin text-brass" />
              <p className="text-sm text-slate">Initializing secure payment via Paystack…</p>
            </div>
          )
        ) : (
          // Paystack OFF — pay by the school's preferred method + declare
          <div className="space-y-5">
            <div className="rounded-xl bg-white p-4 card-elevate">
              <p className="text-xs uppercase tracking-wide text-slate">Outstanding balance</p>
              <p className="mt-1 font-mono text-2xl text-navy">{formatNaira(outstanding)}</p>
            </div>

            <div className="rounded-xl border border-slate/15 bg-white p-4">
              <p className="flex items-center gap-2 text-sm font-medium text-navy">
                <Banknote className="h-4 w-4 text-brass" /> Pay by your school's preferred method
              </p>
              {methods?.accountNumber ? (
                <dl className="mt-3 space-y-1.5 text-sm">
                  {methods.bankName && (
                    <div className="flex justify-between">
                      <dt className="text-slate">Bank</dt>
                      <dd className="font-mono text-navy">{methods.bankName}</dd>
                    </div>
                  )}
                  {methods.accountName && (
                    <div className="flex justify-between">
                      <dt className="text-slate">Account name</dt>
                      <dd className="font-mono text-navy">{methods.accountName}</dd>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <dt className="text-slate">Account number</dt>
                    <dd className="font-mono text-navy">{methods.accountNumber}</dd>
                  </div>
                </dl>
              ) : (
                <p className="mt-2 text-xs text-slate">
                  This school has not published bank details yet. Contact the school for how to pay.
                </p>
              )}
              {methods?.paymentInstructions && (
                <p className="mt-3 whitespace-pre-line text-xs text-slate">
                  {methods.paymentInstructions}
                </p>
              )}
            </div>

            <div className="rounded-xl border border-brass/30 bg-brass/5 p-4">
              <p className="text-sm font-medium text-navy">I've made a payment</p>
              <p className="mt-1 text-xs text-slate">
                Submit the details below. Your payment becomes a fee credit only after your school's
                finance team approves it.
              </p>
              <div className="mt-3 space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-navy">Amount paid (₦)</Label>
                  <Input
                    inputMode="numeric"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ""))}
                    className="h-11 border-slate/30 bg-white font-mono text-navy"
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-navy">Payment date</Label>
                    <Input
                      type="date"
                      value={payDate}
                      onChange={(e) => setPayDate(e.target.value)}
                      className="h-11 border-slate/30 bg-white text-navy"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-navy">Method</Label>
                    <select
                      value={method}
                      onChange={(e) => setMethod(e.target.value)}
                      className="h-11 rounded-md border border-slate/30 bg-white px-3 text-navy"
                    >
                      {MANUAL_METHODS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-navy">Transaction / reference number</Label>
                  <Input
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="e.g. transfer reference"
                    className="h-11 border-slate/30 bg-white text-navy"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-navy">Note (optional)</Label>
                  <Textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    rows={2}
                    className="border-slate/30 bg-white text-navy"
                    placeholder="Any extra detail for the finance team"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-navy">Proof / receipt link (optional)</Label>
                  <Input
                    value={proofUrl}
                    onChange={(e) => setProofUrl(e.target.value)}
                    placeholder="https://…"
                    className="h-11 border-slate/30 bg-white text-navy"
                  />
                </div>
                <Button
                  className="h-11 w-full rounded-xl bg-navy text-parchment hover:bg-navy-soft"
                  disabled={submitting || numericAmount <= 0}
                  onClick={submitManual}
                >
                  {submitting ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Shield className="mr-2 h-4 w-4" />
                  )}
                  {submitting ? "Submitting…" : "Submit payment for approval"}
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function Receipt({
  child,
  amount,
  method,
  reference,
  balance,
}: {
  child: Child;
  amount: number;
  method: string;
  reference: string;
  balance: number;
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate/20 bg-white card-elevate">
      <div className="flex items-center gap-3 bg-navy px-5 py-4">
        <VerifiedBadge className="h-9 w-9" markClassName="text-navy" />
        <div className="min-w-0">
          <p className="truncate font-display text-base text-parchment">{child.school}</p>
          <p className="text-xs text-parchment/70">Official payment receipt</p>
        </div>
      </div>
      <dl className="divide-y divide-slate/15 px-5 py-2 text-sm">
        {[
          ["Receipt number", reference],
          ["Pupil", child.name],
          ["Student ID", child.studentId],
          ["Class", child.className],
          ["Method", method],
          ["Amount paid", formatNaira(amount)],
          ["Balance after payment", formatNaira(balance)],
        ].map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-3 py-2.5">
            <dt className="text-slate">{label}</dt>
            <dd className="truncate text-right font-mono text-navy">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex items-center justify-between gap-3 bg-parchment px-5 py-3">
        <span className="font-mono text-xs text-slate">Verified by SchoolPay Lite</span>
      </div>
    </div>
  );
}
