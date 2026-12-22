import { createFileRoute, Navigate, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CreditCard, Loader2, CheckCircle2 } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, Pill, Money } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { FeeBreakdown } from "@/components/FeeBreakdown";
import { useAuth } from "@/lib/auth-context";
import { useAsync, useSchoolSubscription } from "@/lib/supabase-data";
import { FOUNDING_LICENCE_PRICE, INCLUDED_SUPPORT_MONTHS, LICENCE_PRICE, formatNaira } from "@/lib/pricing";
import { getAiSettingsServer } from "@/lib/ai-settings.server";
import { getBillingSummary } from "@/lib/licence-billing.server";
import {
  initializeAiPremiumPayment,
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
  component: () => <Navigate to="/principal" replace />,
});

export function SubscriptionPaymentPage({ readOnly = false }: { readOnly?: boolean } = {}) {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: subscription, loading, reload } = useSchoolSubscription(schoolId);
  const { data: summary, reload: reloadSummary } = useAsync(
    async () => (schoolId ? getBillingSummary({ data: { schoolId } }) : null),
    [schoolId],
  );

  const search = useSearch({ strict: false }) as { reference?: string };
  const navigate = useNavigate();

  const [busy, setBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiUntil, setAiUntil] = useState<string | null>(null);
  useEffect(() => {
    if (readOnly) return;
    void getAiSettingsServer().then((r) => setAiUntil(r.ok && r.plan === "premium" ? (r.premiumUntil ?? "on") : null));
  }, [readOnly]);

  async function buyPremiumAi() {
    if (!session?.email) return;
    setAiBusy(true);
    const r = await initializeAiPremiumPayment({
      data: { email: session.email, callbackPath: "/dashboard/owner/subscription-payment" },
    });
    if (!r.ok) { setAiBusy(false); toast.error(r.error); return; }
    window.location.href = r.authorizationUrl;
  }
  const [verifying, setVerifying] = useState(false);
  const [verified, setVerified] = useState<"success" | "failed" | null>(null);

  const licencePaid = summary?.licencePaid ?? false;
  const founding = summary?.founding ?? false;
  const billedTier = summary?.billedTier ?? null;
  const pupilCount = summary?.pupilCount ?? 0;
  const managementFee = summary?.managementFee ?? 0;
  const licencePrice = summary?.licencePrice ?? (founding ? FOUNDING_LICENCE_PRICE : LICENCE_PRICE);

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
        plan: null,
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

  return (
    <div>
      <PageHeader
        title="Licence & Payment"
        description={readOnly ? "What the school pays SchoolPay Lite: licence, yearly management fee and add-ons." : "One-time licence with the first year of hosting and support included."}
      />

      {readOnly ? (
        <div className="mb-6 rounded-xl border border-hairline bg-secondary/40 px-4 py-3 text-sm text-muted-foreground">
          This is what the school pays SchoolPay Lite. Only the school owner can make these payments. It is here so
          you can understand the school&apos;s costs and plan fees around them.
        </div>
      ) : null}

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
        ) : licencePaid ? (
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Licence</p>
              <p className="mt-1 font-display text-lg font-semibold">One-time licence — paid</p>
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
                {formatNaira(managementFee)}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            You haven&apos;t bought your licence yet. It&apos;s one flat, one-time payment, and the
            first {INCLUDED_SUPPORT_MONTHS} months of hosting, updates and support are included.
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
                  <p className="text-sm font-medium">
                    {billedTier} school ({pupilCount.toLocaleString("en-NG")} pupils) — one more year
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {supportOver
                      ? "Your support year has ended."
                      : `Paying now adds 12 months after ${supportEnd ?? "your current end date"}.`}
                  </p>
                </div>
                <Money value={managementFee} className="text-xl font-semibold" />
                {!readOnly && <Button onClick={() => pay()} disabled={busy}>
                  {busy ? (
                    <>
                      <Loader2 className="mr-1.5 size-4 animate-spin" /> Redirecting…
                    </>
                  ) : (
                    <>
                      <CreditCard className="mr-1.5 size-4" /> Pay management fee
                    </>
                  )}
                </Button>}
              </div>
            </SectionCard>
          </div>

        </>
      ) : (
        <div className="mt-6">
          <SectionCard
            title="Buy your licence"
            description={
              founding
                ? "Founding School Program: 30% off your licence, and your management fee is locked in."
                : "One flat licence for every school. Year 1 hosting, updates and support included."
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-hairline bg-secondary/40 px-4 py-3.5">
              <div>
                <p className="text-sm font-medium">SchoolPay Lite licence</p>
                <p className="text-xs text-muted-foreground">
                  One-time payment · first {INCLUDED_SUPPORT_MONTHS} months of hosting and support
                  included
                  {billedTier
                    ? ` · then ${formatNaira(managementFee)}/year (${billedTier} school, ${pupilCount.toLocaleString("en-NG")} pupils)`
                    : ""}
                </p>
              </div>
              <Money value={licencePrice} className="text-xl font-semibold" />
              {!readOnly && <Button onClick={() => pay()} disabled={busy}>
                {busy ? (
                  <>
                    <Loader2 className="mr-1.5 size-4 animate-spin" /> Redirecting…
                  </>
                ) : (
                  <>
                    <CreditCard className="mr-1.5 size-4" /> Buy licence
                  </>
                )}
              </Button>}
            </div>
          </SectionCard>
        </div>
      )}

      <div className="mt-6">
        <SectionCard title="What your management fee pays for" description="From year 2, every line below is what keeps your school running.">
          <FeeBreakdown
            tier={billedTier ?? "Starter"}
            premiumAction={
              readOnly ? null : (
                <div className="flex flex-wrap items-center gap-3">
                  <Button onClick={buyPremiumAi} disabled={aiBusy}>
                    {aiBusy ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : <CreditCard className="mr-1.5 size-4" />}
                    {aiUntil ? "Renew Premium AI" : "Buy Premium AI"}
                  </Button>
                  {aiUntil ? (
                    <span className="text-xs text-muted-foreground">
                      Premium AI is on{aiUntil !== "on" ? ` until ${new Date(aiUntil).toLocaleDateString("en-NG")}` : ""}. Renewing adds a year.
                    </span>
                  ) : null}
                </div>
              )
            }
          />
        </SectionCard>
      </div>
    </div>
  );
}
