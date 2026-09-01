import { useEffect, useState } from "react";
import { CreditCard, Loader2, Shield } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatNaira, type Child } from "@/lib/parent-mock";
import { useAuth } from "@/lib/auth-context";
import { initializeFeePayment } from "@/lib/paystack.server";
import { useParent } from "./context";
import { VerifiedBadge } from "./primitives";

type Step = "amount" | "redirecting";

export function PaymentFlow({
  child,
  open,
  onOpenChange,
}: {
  child: Child;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { paidFor } = useParent();
  const { session } = useAuth();
  const outstanding = Math.max(0, child.fees.termTotal - paidFor(child));
  const minimum = Math.min(
    outstanding,
    Math.round((child.fees.termTotal * child.fees.minimumPaymentPercent) / 100),
  );

  const [step, setStep] = useState<Step>("amount");
  const [amount, setAmount] = useState(String(outstanding));

  useEffect(() => {
    if (open) {
      setStep("amount");
      setAmount(String(outstanding));
    }
  }, [open, outstanding]);

  const numericAmount = Number(amount || 0);
  const tooLow = numericAmount < minimum;
  const tooHigh = numericAmount > outstanding;

  async function pay() {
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
    // Redirect to Paystack's hosted checkout
    window.location.href = res.authorizationUrl;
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

            <div className="flex items-center gap-2 rounded-xl border border-slate/15 bg-white px-3 py-2.5">
              <Shield className="h-4 w-4 shrink-0 text-emerald" />
              <p className="text-xs text-slate">
                You'll be redirected to Paystack's secure checkout to complete your payment.
              </p>
            </div>

            <Button
              className="h-12 w-full rounded-xl bg-navy text-parchment hover:bg-navy-soft"
              disabled={tooLow || tooHigh || numericAmount === 0}
              onClick={pay}
            >
              <CreditCard className="mr-2 h-4 w-4" /> Pay {formatNaira(numericAmount)} with Paystack
            </Button>
          </div>
        )}

        {step === "redirecting" && (
          <div className="flex flex-col items-center gap-4 py-12">
            <Loader2 className="h-8 w-8 animate-spin text-brass" />
            <p className="text-sm text-slate">
              Initializing secure payment via Paystack…
            </p>
            <p className="text-xs text-slate">
              You'll be redirected to Paystack's checkout page.
            </p>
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
        <span className="font-mono text-xs text-slate">Verified by SchoolPay Lite</span>
      </div>
    </div>
  );
}
