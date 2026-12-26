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
import { AI_PREMIUM_YEARLY, FOUNDING_LICENCE_PRICE, INCLUDED_SUPPORT_MONTHS, LICENCE_PRICE, formatNaira } from "@/lib/pricing";
import { getAiSettingsServer } from "@/lib/ai-settings.server";
import { getTransferOptionServer, reportTransferServer } from "@/lib/platform-payments.server";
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
  const [transfer, setTransfer] = useState<Awaited<ReturnType<typeof getTransferOptionServer>> | null>(null);
  const [trfBusy, setTrfBusy] = useState(false);
  const [trfRef, setTrfRef] = useState<string | null>(null);
  useEffect(() => {
    if (readOnly) return;
    void getTransferOptionServer().then(setTransfer).catch(() => setTransfer(null));
  }, [readOnly]);
  async function reportTransfer() {
    if (!schoolId) return;
    setTrfBusy(true);
    const r = await reportTransferServer({ data: { schoolId } });
    setTrfBusy(false);
    if (!r.ok) return toast.error(r.error);
    setTrfRef(r.reference);
    toast.success("Thank you. We will confirm your transfer shortly.");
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
  const fmtDate = (d: string | null | undefined) =>
    d ? new Date(d).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" }) : "—";
  // Years paid for = from the day the licence was bought to the end of the paid support year.
  const yearsPaid =
    licencePaid && summary?.licencePaidAt && supportEnd
      ? Math.max(1, Math.round((new Date(supportEnd).getTime() - new Date(summary.licencePaidAt).getTime()) / (365.25 * 86400000)))
      : 0;
  const daysLeft = supportEnd ? Math.ceil((new Date(supportEnd).getTime() - Date.now()) / 86400000) : null;
  const payButton = (label: string) =>
    readOnly ? null : (
      <Button onClick={() => pay()} disabled={busy} className="w-full sm:w-auto">
        {busy ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : <CreditCard className="mr-1.5 size-4" />}
        {busy ? "Redirecting…" : label}
      </Button>
    );

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        title="Licence & Payment"
        description={readOnly ? "What the school pays SchoolPay Lite. Shown so you can plan fees around it." : "Your licence, how long you are covered, and what to pay next."}
      />

      {verifying ? (
        <div className="flex items-center gap-3 rounded-2xl border border-hairline bg-card px-4 py-4 text-sm text-muted-foreground">
          <Loader2 className="size-5 animate-spin" /> Confirming your payment…
        </div>
      ) : verified === "success" ? (
        <div className="flex items-center gap-3 rounded-2xl border border-emerald/40 bg-emerald-soft/40 px-4 py-3.5">
          <CheckCircle2 className="size-5 text-emerald" />
          <p className="text-sm font-medium text-emerald">Payment received. Your school is up to date.</p>
        </div>
      ) : null}

      {readOnly ? (
        <p className="rounded-xl bg-secondary/40 px-4 py-3 text-sm text-muted-foreground">
          Only the school owner can make these payments.
        </p>
      ) : null}

      {/* 1. Where you stand */}
      <div className="rounded-2xl border border-hairline bg-card p-5 shadow-sm sm:p-6">
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading…
          </div>
        ) : licencePaid ? (
          <>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Covered until</p>
                <p className="mt-1 font-display text-3xl font-semibold">{fmtDate(supportEnd)}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {supportOver
                    ? "Your paid year has ended. Renew to keep AI, SMS, WhatsApp and updates."
                    : daysLeft !== null && daysLeft <= 60
                      ? `${daysLeft} days left. Renew soon so nothing is interrupted.`
                      : "Hosting, updates and support are active."}
                </p>
              </div>
              {status ? (
                <Pill tone={status === "active" ? "emerald" : status === "trial" ? "gold" : "slate"}>
                  {status === "management_due" ? "renewal due" : status}
                </Pill>
              ) : null}
            </div>
            <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-hairline pt-4 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Years paid for</dt>
                <dd className="mt-0.5 font-display text-xl font-semibold">{yearsPaid}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Licence bought</dt>
                <dd className="mt-0.5 font-medium">{fmtDate(summary?.licencePaidAt)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Licence</dt>
                <dd className="mt-0.5 font-medium text-emerald">Paid, yours for good</dd>
              </div>
            </dl>
          </>
        ) : (
          <>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Not yet active</p>
            <p className="mt-1 font-display text-2xl font-semibold">Buy your licence to unlock the full school system</p>
            <p className="mt-2 text-sm text-muted-foreground">
              One payment, no monthly bills. The first {INCLUDED_SUPPORT_MONTHS} months of hosting, updates and support are included.
            </p>
          </>
        )}
      </div>

      {/* 2. What to pay next */}
      <div className="rounded-2xl border border-hairline bg-card p-5 shadow-sm sm:p-6">
        {licencePaid ? (
          <>
            <p className="text-sm font-semibold">Renew for one more year</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {billedTier} school, {pupilCount.toLocaleString("en-NG")} pupils.{" "}
              {supportOver ? "Starts from today." : `Adds 12 months after ${fmtDate(supportEnd)}.`}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <Money value={managementFee} className="text-2xl font-semibold" />
              {payButton("Pay management fee")}
            </div>
          </>
        ) : (
          <>
            <p className="text-sm font-semibold">SchoolPay Lite licence</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {founding ? "Founding School price, 30% off, and your yearly fee is locked in." : "One flat licence for every school."}
              {billedTier ? ` After year 1: ${formatNaira(managementFee)} a year (${billedTier} school).` : ""}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <Money value={licencePrice} className="text-2xl font-semibold" />
              {payButton("Buy licence")}
            </div>
          </>
        )}
      </div>

      {/* 2b. Bank transfer (only when the platform has switched it on) */}
      {transfer && transfer.enabled && !readOnly ? (
        <div className="rounded-2xl border border-hairline bg-card p-5 shadow-sm sm:p-6">
          <p className="text-sm font-semibold">Prefer to pay by bank transfer?</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Transfer the exact amount above, then tell us. We confirm it and activate your school.
          </p>
          <dl className="mt-4 grid gap-3 rounded-xl bg-secondary/40 p-4 text-sm sm:grid-cols-3">
            <div><dt className="text-xs text-muted-foreground">Bank</dt><dd className="font-medium">{transfer.bankName}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Account number</dt><dd className="numeric font-medium">{transfer.accountNumber}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Account name</dt><dd className="font-medium">{transfer.accountName}</dd></div>
          </dl>
          {transfer.instructions ? <p className="mt-3 text-xs text-muted-foreground">{transfer.instructions}</p> : null}
          {trfRef ? (
            <p className="mt-4 rounded-xl bg-emerald-soft/40 px-4 py-3 text-sm text-emerald">
              Reported. Use <span className="numeric font-semibold">{trfRef}</span> as your transfer narration. We'll activate your school once the money is confirmed.
            </p>
          ) : (
            <Button variant="outline" className="mt-4 w-full sm:w-auto" onClick={reportTransfer} disabled={trfBusy}>
              {trfBusy ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null}
              I have paid by transfer
            </Button>
          )}
        </div>
      ) : null}

      {/* 3. Premium AI */}
      <div className="rounded-2xl border border-hairline bg-card p-5 shadow-sm sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">Premium AI <span className="font-normal text-muted-foreground">(optional)</span></p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Faster, better answers and the choice of Google Gemini. Without it the assistant still works on free models.
            </p>
          </div>
          <span className="numeric shrink-0 text-sm font-semibold">{formatNaira(AI_PREMIUM_YEARLY)}/yr</span>
        </div>
        {aiUntil ? (
          <p className="mt-2 text-xs text-emerald">Active{aiUntil !== "on" ? ` until ${fmtDate(aiUntil)}` : ""}. Renewing adds a year.</p>
        ) : null}
        {!readOnly ? (
          <Button variant={aiUntil ? "outline" : "default"} className="mt-4 w-full sm:w-auto" onClick={buyPremiumAi} disabled={aiBusy}>
            {aiBusy ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : <CreditCard className="mr-1.5 size-4" />}
            {aiUntil ? "Renew Premium AI" : "Get Premium AI"}
          </Button>
        ) : null}
      </div>

      {/* 4. Payment history */}
      <div className="rounded-2xl border border-hairline bg-card p-5 shadow-sm sm:p-6">
        <p className="text-sm font-semibold">Payments to SchoolPay Lite</p>
        {summary?.history?.length ? (
          <ul className="mt-3 divide-y divide-border/70 text-sm">
            {summary.history.map((h, i) => (
              <li key={i} className="flex items-center justify-between gap-3 py-2.5">
                <div>
                  <p className="font-medium">{h.label}</p>
                  <p className="text-xs text-muted-foreground">{fmtDate(h.date)}</p>
                </div>
                <Money value={h.amountKobo / 100} className="font-medium" />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">No payments yet.</p>
        )}
        <p className="mt-3 text-xs text-muted-foreground">These are not school fees. They are never counted in your fee reports.</p>
      </div>

      {/* 5. What the fee covers, tucked away */}
      <details className="group rounded-2xl border border-hairline bg-card p-5 shadow-sm sm:p-6">
        <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold">
          What the yearly fee pays for
          <span className="text-xs font-normal text-muted-foreground group-open:hidden">Show</span>
          <span className="hidden text-xs font-normal text-muted-foreground group-open:inline">Hide</span>
        </summary>
        <div className="mt-4">
          <FeeBreakdown tier={billedTier ?? "Starter"} />
        </div>
      </details>
    </div>
  );
}
