import { useEffect, useState } from "react";
import { Banknote, CreditCard, Loader2, Printer, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatNaira, type Child } from "@/lib/parent-mock";
import { useParent } from "./context";
import { StatusPill, VerifiedBadge } from "./primitives";
import { cn } from "@/lib/utils";

type Step = "amount" | "method" | "processing" | "success" | "receipt";
type Method = "Card" | "Bank transfer" | "USSD";

const methods: { key: Method; icon: typeof CreditCard; hint: string }[] = [
  { key: "Card", icon: CreditCard, hint: "Debit card — instant confirmation" },
  { key: "Bank transfer", icon: Banknote, hint: "One-time account number" },
  { key: "USSD", icon: Smartphone, hint: "Dial from any mobile phone" },
];

export function PaymentFlow({
  child,
  open,
  onOpenChange,
}: {
  child: Child;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { paidFor, recordMockPayment } = useParent();
  const outstanding = Math.max(0, child.fees.termTotal - paidFor(child));
  const minimum = Math.min(
    outstanding,
    Math.round((child.fees.termTotal * child.fees.minimumPaymentPercent) / 100),
  );

  const [step, setStep] = useState<Step>("amount");
  const [amount, setAmount] = useState(String(outstanding));
  const [method, setMethod] = useState<Method>("Card");
  const [reference, setReference] = useState("SPL-RCP-0000000");

  useEffect(() => {
    if (open) {
      setStep("amount");
      setAmount(String(outstanding));
      setMethod("Card");
    }
  }, [open, outstanding]);

  useEffect(() => {
    if (step !== "processing") return;
    const t = setTimeout(() => {
      setReference(`SPL-RCP-${Math.floor(1000000 + Math.random() * 8999999)}`);
      recordMockPayment(child.id, Number(amount));
      setStep("success");
    }, 1400);
    return () => clearTimeout(t);
  }, [step, amount, child.id, recordMockPayment]);

  const numericAmount = Number(amount || 0);
  const tooLow = numericAmount < minimum;
  const tooHigh = numericAmount > outstanding;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl border-slate/20 bg-parchment sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-xl text-navy">
            {step === "receipt" ? "Payment receipt" : `Pay school fees — ${child.name}`}
          </DialogTitle>
        </DialogHeader>

        {step === "amount" && (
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

            <Button
              className="h-12 w-full rounded-xl bg-navy text-parchment hover:bg-navy-soft"
              disabled={tooLow || tooHigh || numericAmount === 0}
              onClick={() => setStep("method")}
            >
              Continue to payment method
            </Button>
          </div>
        )}

        {step === "method" && (
          <div className="space-y-4">
            <p className="text-sm text-slate">
              Paying <span className="font-mono text-navy">{formatNaira(numericAmount)}</span> toward{" "}
              {child.name}'s fees.
            </p>
            <div className="space-y-3">
              {methods.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setMethod(m.key)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl border bg-white p-4 text-left transition-colors",
                    method === m.key ? "border-brass ring-1 ring-brass" : "border-slate/20",
                  )}
                >
                  <m.icon className="h-5 w-5 shrink-0 text-brass" />
                  <span className="min-w-0">
                    <span className="block font-medium text-navy">{m.key}</span>
                    <span className="block text-xs text-slate">{m.hint}</span>
                  </span>
                </button>
              ))}
            </div>
            <p className="text-xs text-slate">
              Demo only — no live payment is initiated and no card details are collected.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                variant="outline"
                className="h-12 flex-1 rounded-xl border-slate/30 text-navy"
                onClick={() => setStep("amount")}
              >
                Back
              </Button>
              <Button
                className="h-12 flex-1 rounded-xl bg-brass text-navy hover:bg-brass/90"
                onClick={() => setStep("processing")}
              >
                Pay {formatNaira(numericAmount)}
              </Button>
            </div>
          </div>
        )}

        {step === "processing" && (
          <div className="flex flex-col items-center gap-3 py-12">
            <Loader2 className="h-8 w-8 animate-spin text-brass" />
            <p className="text-sm text-slate">Confirming your {method.toLowerCase()} payment…</p>
          </div>
        )}

        {step === "success" && (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <VerifiedBadge className="h-14 w-14" />
            <p className="font-display text-2xl text-navy">Payment successful</p>
            <p className="font-mono text-lg text-emerald">{formatNaira(numericAmount)}</p>
            <p className="text-sm text-slate">
              Receipt <span className="font-mono">{reference}</span> has been issued to your email.
            </p>
            <div className="mt-4 flex w-full flex-col gap-2 sm:flex-row">
              <Button
                variant="outline"
                className="h-12 flex-1 rounded-xl border-slate/30 text-navy"
                onClick={() => onOpenChange(false)}
              >
                Back to dashboard
              </Button>
              <Button
                className="h-12 flex-1 rounded-xl bg-navy text-parchment hover:bg-navy-soft"
                onClick={() => setStep("receipt")}
              >
                View receipt
              </Button>
            </div>
          </div>
        )}

        {step === "receipt" && (
          <div className="space-y-4">
            <Receipt
              child={child}
              amount={numericAmount}
              method={method}
              reference={reference}
              balance={Math.max(0, outstanding - numericAmount)}
            />
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                variant="outline"
                className="h-12 flex-1 rounded-xl border-slate/30 text-navy"
                onClick={() => onOpenChange(false)}
              >
                Close
              </Button>
              <Button className="h-12 flex-1 rounded-xl bg-brass text-navy hover:bg-brass/90">
                <Printer className="mr-2 h-4 w-4" /> Download PDF
              </Button>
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
          ["Student", child.name],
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
        <StatusPill label="Verified by SchoolPay Lite" tone="gold" />
        <span className="font-mono text-xs text-slate">Demo receipt</span>
      </div>
    </div>
  );
}
