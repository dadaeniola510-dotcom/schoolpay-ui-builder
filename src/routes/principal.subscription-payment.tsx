import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CreditCard, Loader2, CheckCircle2, Crown } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, Pill, Money } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-context";
import { useAsync, useSchoolSubscription } from "@/lib/supabase-data";
import {
  INCLUDED_SUPPORT_MONTHS,
  PRICING_TIERS,
  formatNaira,
  tierInfo,
  type PricingTier,
} from "@/lib/pricing";
import { getBillingSummary } from "@/lib/licence-billing.server";
import {
  initializeSubscriptionPayment,
  verifyPaystackPayment,
} from "@/lib/paystack.server";

export const Route = createFileRoute("/principal/subscription-payment")({
  head: () => ({
    meta: [
      { title: "Licence & Payment — SchoolPay Lite" },
      {
        name: "description",
        content: "Buy your SchoolPay Lite licence or pay the annual management fee.",
      },
    ],
  }),
  component: SubscriptionPaymentPage,
});

const PAID_TIERS = PRICING_TIERS.filter((t) => t.name !== "Free");

export function SubscriptionPaymentPage() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: subscription, loading, reload } = useSchoolSubscription(schoolId);
  const { data: summary, reload: reloadSummary } = useAsync(
    async () => (schoolId ? getBillingSummary({ data: { schoolId } }) : null),
    [schoolId],
  );

  const search = useSearch({ strict: false }) as { reference?: string };
  const navigate = useNavigate();

  const [selected, setSelected] = useState<PricingTier>("Small");
  const [busy, setBusy] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verified, setVerified] = useState<"success" | "failed" | null>(null);

  const licencePaid = summary?.licencePaid ?? false;
  const founding = summary?.founding ?? false;
  const currentPlan = (summary?.currentPlan ?? null) as PricingTier | null;
  const currentInfo = currentPlan ? tierInfo(currentPlan) : undefined;

  // Callback: the payment provider redirects back with ?reference=...
  useEffect(() => {
    if (!search.reference) return;
    let cancelled = false;
    setVerifying(true);
    verifyPaystackPayment({ data: search.reference }).then((res) => {
      if (cancelled) return;
      setVerifying(false);
      if (res.ok && res.status === "success") {
        setVerified("success");
        toast.success("Payment confirmed");
        reload();
        reloadSummary();
      } else {
        setVerified("failed");
        toast.error(res.ok ? `Payment status: ${res.status}` : res.error);
      }
      navigate({ to: window.location.pathname, replace: true });
    });
    return () => {
      cancelled = true;
    };
  }, [search.reference]);

  // Licence price shown for a tier (founding discount applied if the school is a member).
  const licenceOf = (name: PricingTier) => {
    const t = tierInfo(name);
    return t ? (founding ? t.foundingPrice : t.price) : 0;
  };

  // What the Pay button will charge. The server recomputes this; this is display only.
  function amountFor(plan: PricingTier | null): number {
    if (!licencePaid) return licenceOf(selected);
    if (!plan || plan === currentPlan) return currentInfo?.managementFee ?? 0;
    return Math.max(0, licenceOf(plan) - (currentPlan ? licenceOf(currentPlan) : 0));
  }

  async function pay(plan: PricingTier | null) {
    if (!session?.email || !schoolId) {
      toast.error("Your account isn't linked to a school.");
      return;
    }
    setBusy(true);
    const res = await initializeSubscriptionPayment({
      data: {
        email: session.email,
        schoolId,
        plan,
        callbackPath: window.location.pathname,
      },
    });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    window.location.href = res.authorizationUrl;
  }

  const status = subscription?.status;
  const supportEnd = summary?.supportEndsOn ?? subscription?.renews_on ?? null;
  const supportOver = licencePaid && supportEnd ? new Date(supportEnd) < new Date() : false;

  const upgradeTiers = licencePaid
    ? PAID_TIERS.filter((t) => currentPlan && t.minPupils > (currentInfo?.minPupils ?? 0))
    : [];

  return (
    <div>
      <PageHeader
        title="Licence & Payment"
        description="One-time licence with the first year of hosting and support included. Free schools don't need to pay."
      />

      {verifying ? (
        <SectionCard title="Verifying payment">
          <div className="flex items-center gap-3 py-6">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Confirming your payment…</p>
          </div>
        </SectionCard>
      ) : verified === "success" ? (
        <div className="mb-6 flex items-center gap-3 rounded-xl border border-emerald/40 bg-emerald-soft/40 px-4 py-3.5">
          <CheckCircle2 className="size-5 text-emerald" />
          <p className="text-sm font-medium text-emerald">Payment received — your school is up to date.</p>
        </div>
      ) : null}

      <SectionCard
        title="Your licence"
        description="Your school's plan and support status."
        actions={
          status ? (
            <Pill tone={status === "active" ? "emerald" : status === "trial" ? "gold" : "slate"}>
              {status === "management_due" ? "management fee due" : status}
            </Pill>
          ) : null
        }
      >
        {loading ? (
          <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading…
          </div>
        ) : licencePaid && currentPlan ? (
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Licence</p>
              <p className="mt-1 font-display text-lg font-semibold">{currentPlan} — paid</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                Hosting &amp; support {supportOver ? "ended" : "until"}
              </p>
              <p className="mt-1 font-display text-lg font-semibold">{supportEnd ?? "—"}</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                Annual management fee
              </p>
              <p className="mt-1 font-display text-lg font-semibold">
                {formatNaira(currentInfo?.managementFee ?? 0)}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            You haven&apos;t bought your licence yet. Choose your tier below — it&apos;s a one-time
            payment, and the first {INCLUDED_SUPPORT_MONTHS} months of hosting, updates and support
            are included.
          </p>
        )}
      </SectionCard>

      {licencePaid ? (
        <>
          <div className="mt-6">
            <SectionCard
              title="Annual management fee"
              description="Covers hosting, updates, support and the AI, SMS and WhatsApp services for another year. If it isn't paid, your data and core features stay; the premium services pause."
            >
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-hairline bg-secondary/40 px-4 py-3.5">
                <div>
                  <p className="text-sm font-medium">{currentPlan} — one more year</p>
                  <p className="text-xs text-muted-foreground">
                    {supportOver
                      ? "Your support year has ended."
                      : `Paying now adds 12 months after ${supportEnd ?? "your current end date"}.`}
                  </p>
                </div>
                <Money value={amountFor(null)} className="text-xl font-semibold" />
                <Button onClick={() => pay(null)} disabled={busy}>
                  {busy ? (
                    <>
                      <Loader2 className="mr-1.5 size-4 animate-spin" /> Redirecting…
                    </>
                  ) : (
                    <>
                      <CreditCard className="mr-1.5 size-4" /> Pay management fee
                    </>
                  )}
                </Button>
              </div>
            </SectionCard>
          </div>

          {upgradeTiers.length > 0 ? (
            <div className="mt-6">
              <SectionCard
                title="Upgrade your licence"
                description="Growing past your tier? Pay only the difference between the two licence prices."
              >
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {upgradeTiers.map((t) => (
                    <div key={t.name} className="rounded-xl border border-hairline bg-card p-4">
                      <span className="font-display text-base font-semibold">{t.name}</span>
                      <p className="mt-2 text-2xl font-semibold numeric">
                        +{formatNaira(amountFor(t.name))}
                      </p>
                      <p className="text-xs text-muted-foreground">{t.pupils}</p>
                      <Button
                        className="mt-3 w-full"
                        variant="outline"
                        disabled={busy}
                        onClick={() => pay(t.name)}
                      >
                        Upgrade to {t.name}
                      </Button>
                    </div>
                  ))}
                </div>
              </SectionCard>
            </div>
          ) : null}
        </>
      ) : (
        <div className="mt-6">
          <SectionCard
            title="Choose your tier"
            description={
              founding
                ? "Founding School Program: 30% off your licence, and your management fee is locked in."
                : "One-time licence by pupil count. Year 1 hosting, updates and support included."
            }
          >
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {PAID_TIERS.map((t) => {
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
                    <p className="mt-2 text-2xl font-semibold numeric">
                      {formatNaira(licenceOf(t.name))}
                      {t.name === "Large" ? "+" : ""}
                    </p>
                    <p className="text-xs text-muted-foreground">{t.pupils}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Then {formatNaira(t.managementFee)}/year from year 2
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-hairline bg-secondary/40 px-4 py-3.5">
              <div>
                <p className="text-sm font-medium">{selected} licence</p>
                <p className="text-xs text-muted-foreground">
                  One-time payment · first {INCLUDED_SUPPORT_MONTHS} months of hosting and support
                  included
                </p>
              </div>
              <Money value={amountFor(selected)} className="text-xl font-semibold" />
              <Button onClick={() => pay(selected)} disabled={busy}>
                {busy ? (
                  <>
                    <Loader2 className="mr-1.5 size-4 animate-spin" /> Redirecting…
                  </>
                ) : (
                  <>
                    <CreditCard className="mr-1.5 size-4" /> Buy licence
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
