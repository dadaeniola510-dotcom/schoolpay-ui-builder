import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CreditCard, Loader2, CheckCircle2, Crown } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, Pill, Money } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-context";
import { useSchoolSubscription } from "@/lib/supabase-data";
import { PRICING_TIERS, formatNaira, type PricingTier } from "@/lib/pricing";
import {
  initializeSubscriptionPayment,
  verifyPaystackPayment,
} from "@/lib/paystack.server";

export const Route = createFileRoute("/principal/subscription-payment")({
  head: () => ({
    meta: [
      { title: "Subscription & Payment — SchoolPay Lite" },
      {
        name: "description",
        content: "Activate or upgrade your SchoolPay Lite subscription via Paystack.",
      },
    ],
  }),
  component: SubscriptionPaymentPage,
});

export function SubscriptionPaymentPage() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: subscription, loading, reload } = useSchoolSubscription(schoolId);

  const search = useSearch({ strict: false }) as { reference?: string };
  const navigate = useNavigate();

  const [selected, setSelected] = useState<PricingTier>("Small");
  const [founding, setFounding] = useState(true);
  const [busy, setBusy] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verified, setVerified] = useState<"success" | "failed" | null>(null);

  // Callback: Paystack redirects back with ?reference=...
  useEffect(() => {
    if (!search.reference) return;
    let cancelled = false;
    setVerifying(true);
    verifyPaystackPayment({ data: search.reference }).then((res) => {
      if (cancelled) return;
      setVerifying(false);
      if (res.ok && res.status === "success") {
        setVerified("success");
        toast.success("Payment confirmed — subscription activated");
        reload();
      } else {
        setVerified("failed");
        toast.error(res.ok ? `Payment status: ${res.status}` : res.error);
      }
      // Clean the reference off the URL — use current path so it works from any route.
      navigate({ to: window.location.pathname, replace: true });
    });
    return () => {
      cancelled = true;
    };
  }, [search.reference]);

  async function pay() {
    if (!session?.email || !schoolId) {
      toast.error("Your account isn't linked to a school.");
      return;
    }
    setBusy(true);
    const res = await initializeSubscriptionPayment({
      data: {
        email: session.email,
        schoolId,
        plan: selected,
        founding,
        callbackPath: window.location.pathname,
      },
    });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    // Redirect to Paystack's hosted checkout.
    window.location.href = res.authorizationUrl;
  }

  const status = subscription?.status;
  const plan = subscription?.plan;
  const isActive = status === "active";
  const currentPlanName = isActive ? plan : null;
  const amountNaira = (PRICING_TIERS.find((t) => t.name === selected)?.price ?? 0) / (founding ? 2 : 1);

  // When subscription is active, default to a different plan in the switch grid
  useEffect(() => {
    if (isActive && currentPlanName && selected === currentPlanName) {
      const alt = PRICING_TIERS.find(
        (t) => t.name !== "Free" && t.name !== "Custom" && t.name !== currentPlanName,
      );
      if (alt) setSelected(alt.name);
    }
  }, [isActive, currentPlanName, selected]);

  return (
    <div>
      <PageHeader
        title="Subscription & Payment"
        description="Activate your plan securely with Paystack. Free schools don't need to pay."
      />

      {verifying ? (
        <SectionCard title="Verifying payment">
          <div className="flex items-center gap-3 py-6">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Confirming your payment with Paystack…</p>
          </div>
        </SectionCard>
      ) : verified === "success" ? (
        <div className="mb-6 flex items-center gap-3 rounded-xl border border-emerald/40 bg-emerald-soft/40 px-4 py-3.5">
          <CheckCircle2 className="size-5 text-emerald" />
          <p className="text-sm font-medium text-emerald">Subscription is now active.</p>
        </div>
      ) : null}

      <SectionCard
        title="Current subscription"
        description="Your school's plan and billing status."
        actions={
          status ? (
            <Pill tone={status === "active" ? "emerald" : status === "trial" ? "gold" : "slate"}>
              {status}
            </Pill>
          ) : null
        }
      >
        {loading ? (
          <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading…
          </div>
        ) : subscription ? (
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Plan</p>
              <p className="mt-1 font-display text-lg font-semibold">{plan}</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Amount</p>
              <p className="mt-1 font-display text-lg font-semibold">
                ₦{(subscription.amount_kobo / 100).toLocaleString("en-NG")}
              </p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Renews on</p>
              <p className="mt-1 font-display text-lg font-semibold">
                {subscription.renews_on ?? "—"}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            No active subscription yet. Choose a plan below to get started.
          </p>
        )}
      </SectionCard>

      {isActive ? (
        <div className="mt-6">
          <SectionCard
            title="Your active plan"
            description="Your subscription is active. Select a different tier below to switch plans."
          >
            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-emerald/40 bg-emerald-soft/40 px-5 py-4">
              <CheckCircle2 className="size-6 text-emerald" />
              <div>
                <p className="font-display text-lg font-semibold">{currentPlanName} plan</p>
                <p className="text-sm text-muted-foreground">
                  Status: <span className="font-medium text-emerald">Active</span>
                  {subscription?.renews_on ? ` · Renews on ${subscription.renews_on}` : ""}
                </p>
              </div>
            </div>

            <div className="mt-5">
              <p className="text-sm font-medium text-muted-foreground mb-3">Switch to a different plan</p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {PRICING_TIERS.filter((t) => t.name !== "Free" && t.name !== "Custom" && t.name !== currentPlanName).map((t) => {
                  const price = founding ? t.foundingPrice : t.price;
                  const active = selected === t.name;
                  return (
                    <button
                      key={t.name}
                      type="button"
                      onClick={() => setSelected(t.name)}
                      className={
                        active
                          ? "rounded-xl border-2 border-navy bg-secondary/40 p-4 text-left"
                          : "rounded-xl border border-hairline bg-card p-4 text-left hover:border-navy/40"
                      }
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-base font-semibold">{t.name}</span>
                        {active ? <Crown className="size-4 text-gold" /> : null}
                      </div>
                      <p className="mt-2 text-2xl font-semibold numeric">{formatNaira(price)}</p>
                      <p className="text-xs text-muted-foreground">{t.pupils}</p>
                    </button>
                  );
                })}
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-hairline bg-secondary/40 px-4 py-3.5">
                <div>
                  <p className="text-sm font-medium">Switch to {selected}</p>
                  <p className="text-xs text-muted-foreground">
                    {founding ? "Founding price — first 3 months" : "Regular monthly price"}
                  </p>
                </div>
                <Money value={amountNaira} className="text-xl font-semibold" />
                <Button onClick={pay} disabled={busy}>
                  {busy ? (
                    <>
                      <Loader2 className="mr-1.5 size-4 animate-spin" /> Redirecting…
                    </>
                  ) : (
                    <>
                      <CreditCard className="mr-1.5 size-4" /> Switch to {selected}
                    </>
                  )}
                </Button>
              </div>
            </div>

            <div className="mt-4">
              <button
                type="button"
                onClick={() => setFounding((v) => !v)}
                className="text-xs font-medium text-muted-foreground underline"
              >
                {founding ? "Founding price (50% off)" : "Regular price"}
              </button>
            </div>
          </SectionCard>
        </div>
      ) : (
        <div className="mt-6">
          <SectionCard
            title="Choose a plan"
            description="Founding School Program members get 50% off the first 3 months."
            actions={
              <button
                type="button"
                onClick={() => setFounding((v) => !v)}
                className="text-xs font-medium text-muted-foreground underline"
              >
                {founding ? "Founding price (50% off)" : "Regular price"}
              </button>
            }
          >
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {PRICING_TIERS.filter((t) => t.name !== "Free" && t.name !== "Custom").map((t) => {
                const price = founding ? t.foundingPrice : t.price;
                const active = selected === t.name;
                return (
                  <button
                    key={t.name}
                    type="button"
                    onClick={() => setSelected(t.name)}
                    className={
                      active
                        ? "rounded-xl border-2 border-navy bg-secondary/40 p-4 text-left"
                        : "rounded-xl border border-hairline bg-card p-4 text-left hover:border-navy/40"
                    }
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display text-base font-semibold">{t.name}</span>
                      {active ? <Crown className="size-4 text-gold" /> : null}
                    </div>
                    <p className="mt-2 text-2xl font-semibold numeric">{formatNaira(price)}</p>
                    <p className="text-xs text-muted-foreground">{t.pupils}</p>
                  </button>
                );
              })}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-hairline bg-secondary/40 px-4 py-3.5">
              <div>
                <p className="text-sm font-medium">{selected} plan</p>
                <p className="text-xs text-muted-foreground">
                  {founding ? "Founding price — first 3 months" : "Regular monthly price"}
                </p>
              </div>
              <Money value={amountNaira} className="text-xl font-semibold" />
              <Button onClick={pay} disabled={busy}>
                {busy ? (
                  <>
                    <Loader2 className="mr-1.5 size-4 animate-spin" /> Redirecting…
                  </>
                ) : (
                  <>
                    <CreditCard className="mr-1.5 size-4" /> Pay with Paystack
                  </>
                )}
              </Button>
            </div>
          </SectionCard>
        </div>
      )}
    </div>
  );
}
