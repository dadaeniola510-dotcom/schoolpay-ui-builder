import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { verifyFeePayment } from "@/lib/paystack.server";
import { VerifiedBadge } from "@/components/parent/primitives";
import { formatNaira } from "@/lib/parent-mock";

export const Route = createFileRoute("/parent/payment-callback")({
  head: () => ({
    meta: [
      { title: "Payment Confirmation — SchoolPay Lite" },
      {
        name: "description",
        content: "Confirming your school fee payment via Paystack.",
      },
    ],
  }),
  component: PaymentCallbackPage,
});

function PaymentCallbackPage() {
  const search = useSearch({ strict: false }) as { reference?: string };
  const navigate = useNavigate();

  const [state, setState] = useState<"verifying" | "success" | "failed">("verifying");
  const [amount, setAmount] = useState<number | null>(null);

  useEffect(() => {
    if (!search.reference) return;
    let cancelled = false;
    verifyFeePayment({ data: search.reference })
      .then((res) => {
        if (cancelled) return;
        if (res.ok && res.status === "success") {
          setState("success");
          toast.success("Payment confirmed — your fee balance has been updated");
        } else {
          setState("failed");
          toast.error(res.ok ? `Payment status: ${res.status}` : res.error);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        console.error("verifyFeePayment error:", err);
        setState("failed");
        toast.error("Could not verify payment. If you were charged, please contact your school.");
      });
    return () => {
      cancelled = true;
    };
  }, [search.reference]);

  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center gap-5 py-16 text-center">
      <VerifiedBadge className="h-12 w-12" />

      {state === "verifying" && (
        <>
          <Loader2 className="h-8 w-8 animate-spin text-brass" />
          <div>
            <p className="font-display text-xl text-navy">Verifying payment</p>
            <p className="mt-1 text-sm text-slate">
              Confirming your payment with Paystack…
            </p>
          </div>
        </>
      )}

      {state === "success" && (
        <>
          <CheckCircle2 className="h-14 w-14 text-emerald" />
          <div>
            <p className="font-display text-2xl text-navy">Payment successful</p>
            <p className="mt-2 text-sm text-slate">
              Your fee balance has been updated. You can check your updated
              balance on the dashboard.
            </p>
          </div>
          <Button
            className="h-12 rounded-xl bg-navy px-8 text-parchment hover:bg-navy-soft"
            onClick={() => navigate({ to: "/parent" })}
          >
            Back to dashboard
          </Button>
        </>
      )}

      {state === "failed" && (
        <>
          <XCircle className="h-14 w-14 text-destructive" />
          <div>
            <p className="font-display text-2xl text-navy">Payment not confirmed</p>
            <p className="mt-2 text-sm text-slate">
              We couldn't confirm this payment. If you were charged, please
              contact your school — they'll verify it manually.
            </p>
          </div>
          <Button
            className="h-12 rounded-xl bg-navy px-8 text-parchment hover:bg-navy-soft"
            onClick={() => navigate({ to: "/parent" })}
          >
            Back to dashboard
          </Button>
        </>
      )}
    </div>
  );
}
