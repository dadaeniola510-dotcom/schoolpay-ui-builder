/**
 * One-time licence billing rules (server-only, payment-provider agnostic).
 *
 * Everything about WHAT a school owes and WHAT a successful payment does lives
 * here, so the payment provider (Paystack today, Bachs next) only has to:
 *   1. call `quoteBilling()` to get the amount to charge, and
 *   2. call `applyBillingPayment()` once the provider confirms the money.
 *
 * Kinds of payment:
 *   licence         first purchase of a paid tier (one-time)
 *   upgrade         move to a bigger tier later — pays only the licence difference
 *   management_fee  annual fee from year 2 (hosting, updates, AI/SMS/WhatsApp)
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import {
  INCLUDED_SUPPORT_MONTHS,
  MANAGEMENT_FEE_PERIOD_MONTHS,
  tierInfo,
  type PricingTier,
} from "./pricing";

export type BillingKind = "licence" | "upgrade" | "management_fee";

export type BillingQuote =
  | {
      ok: true;
      kind: BillingKind;
      plan: PricingTier;
      amountNaira: number;
      founding: boolean;
    }
  | { ok: false; error: string };

const PAID_TIERS: PricingTier[] = ["Starter", "Small", "Medium", "Large"];

function tierRank(name: PricingTier): number {
  return PAID_TIERS.indexOf(name);
}

export function addMonths(base: Date, months: number): Date {
  const d = new Date(base);
  d.setMonth(d.getMonth() + months);
  return d;
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * Work out what the school should be charged. The amount is ALWAYS computed
 * here from server-side data — the browser only says which plan it wants.
 */
export async function quoteBilling(
  sb: SupabaseClient,
  schoolId: string,
  requestedPlan: PricingTier | null,
): Promise<BillingQuote> {
  const [{ data: sub }, { data: school }] = await Promise.all([
    sb
      .from("subscriptions")
      .select("plan,licence_paid_at")
      .eq("school_id", schoolId)
      .maybeSingle(),
    sb.from("schools").select("plan,founding_member").eq("id", schoolId).maybeSingle(),
  ]);

  const founding = school?.founding_member === true;
  const licencePaid = !!sub?.licence_paid_at;
  const rawPlan = sub?.plan ?? school?.plan ?? null;
  const currentPlan: PricingTier | null = rawPlan ? (tierInfo(rawPlan)?.name ?? null) : null;

  const licenceOf = (name: PricingTier) => {
    const info = tierInfo(name);
    return info ? (founding ? info.foundingPrice : info.price) : 0;
  };

  // ── Licence not bought yet → first purchase of the chosen tier ──────────
  if (!licencePaid) {
    const plan = requestedPlan ?? currentPlan;
    if (!plan || !PAID_TIERS.includes(plan)) {
      return { ok: false, error: "Choose a paid plan to buy your licence." };
    }
    return { ok: true, kind: "licence", plan, amountNaira: licenceOf(plan), founding };
  }

  // ── Licence already bought ──────────────────────────────────────────────
  if (!currentPlan || !PAID_TIERS.includes(currentPlan)) {
    return { ok: false, error: "No paid licence found for this school." };
  }

  // Same tier (or no tier given) → pay the annual management fee.
  if (!requestedPlan || requestedPlan === currentPlan) {
    const fee = tierInfo(currentPlan)?.managementFee ?? 0;
    return { ok: true, kind: "management_fee", plan: currentPlan, amountNaira: fee, founding };
  }

  // Bigger tier → pay only the licence difference. Downgrades are not offered
  // because the licence is a one-time purchase.
  if (!PAID_TIERS.includes(requestedPlan)) {
    return { ok: false, error: "Unknown plan." };
  }
  if (tierRank(requestedPlan) < tierRank(currentPlan)) {
    return {
      ok: false,
      error: "A licence can't be downgraded. Contact support if your school has become smaller.",
    };
  }
  const diff = licenceOf(requestedPlan) - licenceOf(currentPlan);
  if (diff <= 0) return { ok: false, error: "No upgrade payment is due for that plan." };
  return { ok: true, kind: "upgrade", plan: requestedPlan, amountNaira: diff, founding };
}

/**
 * Apply a CONFIRMED payment. Callers must have already checked idempotency
 * (the payment reference was not processed before) and verified the amount
 * with the provider.
 */
export async function applyBillingPayment(
  sb: SupabaseClient,
  input: {
    schoolId: string;
    kind: BillingKind;
    plan: PricingTier;
    amountKobo: number;
    reference?: string | null;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const now = new Date();
  const { data: sub } = await sb
    .from("subscriptions")
    .select("current_period_end")
    .eq("school_id", input.schoolId)
    .maybeSingle();

  let patch: Record<string, unknown>;
  let event: string;

  if (input.kind === "licence") {
    const supportEnd = isoDate(addMonths(now, INCLUDED_SUPPORT_MONTHS));
    patch = {
      plan: input.plan,
      status: "active",
      licence_paid_at: now.toISOString(),
      current_period_end: supportEnd,
      renews_on: supportEnd,
      suspended_at: null,
      grace_until: null,
    };
    event = "licence_paid";
  } else if (input.kind === "management_fee") {
    // Extend from whichever is later: today, or the end of the current paid
    // year — so paying early never wastes time already paid for.
    const currentEnd = sub?.current_period_end ? new Date(sub.current_period_end) : now;
    const base = currentEnd > now ? currentEnd : now;
    const newEnd = isoDate(addMonths(base, MANAGEMENT_FEE_PERIOD_MONTHS));
    patch = {
      status: "active",
      current_period_end: newEnd,
      renews_on: newEnd,
      suspended_at: null,
      grace_until: null,
    };
    event = "management_fee_paid";
  } else {
    // upgrade: new tier, support year unchanged
    patch = { plan: input.plan, status: "active", suspended_at: null, grace_until: null };
    event = "licence_upgraded";
  }

  const { error } = await sb.from("subscriptions").upsert(
    {
      school_id: input.schoolId,
      amount_kobo: input.amountKobo,
      updated_at: now.toISOString(),
      ...patch,
    },
    { onConflict: "school_id" },
  );
  if (error) {
    return {
      ok: false,
      error: /column.*does not exist|Could not find/i.test(error.message)
        ? "Database migration 0033_one_time_licence.sql has not been applied yet."
        : error.message,
    };
  }

  if (input.kind === "licence" || input.kind === "upgrade") {
    await sb
      .from("schools")
      .update({ plan: input.plan })
      .eq("id", input.schoolId)
      .then(() => undefined, () => undefined);
  }

  await sb
    .from("subscription_events")
    .insert({
      school_id: input.schoolId,
      event,
      reference: input.reference ?? null,
      amount_kobo: input.amountKobo,
      detail: { kind: input.kind, plan: input.plan },
    })
    .then(() => undefined, () => undefined);

  return { ok: true };
}


/* ------------------------------------------------------------------ */
/* Client-callable summary for the billing page                        */
/* ------------------------------------------------------------------ */

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

export type BillingSummary = {
  ok: true;
  founding: boolean;
  licencePaid: boolean;
  currentPlan: PricingTier | null;
  /** End of the included / paid support year (ISO date) or null. */
  supportEndsOn: string | null;
};

/** What the billing page needs to show the right prices (founding flag etc.). */
export const getBillingSummary = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string }) => input)
  .handler(async ({ data }): Promise<BillingSummary> => {
    const sb = svcClient();
    const [{ data: sub }, { data: school }] = await Promise.all([
      sb
        .from("subscriptions")
        .select("plan,licence_paid_at,current_period_end")
        .eq("school_id", data.schoolId)
        .maybeSingle(),
      sb.from("schools").select("plan,founding_member").eq("id", data.schoolId).maybeSingle(),
    ]);
    return {
      ok: true,
      founding: school?.founding_member === true,
      licencePaid: !!sub?.licence_paid_at,
      currentPlan: (() => {
        const raw = sub?.plan ?? school?.plan ?? null;
        return raw ? (tierInfo(raw)?.name ?? null) : null;
      })(),
      supportEndsOn: sub?.current_period_end ?? null,
    };
  });
