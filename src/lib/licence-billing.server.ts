/**
 * One-time licence billing rules (server-only, payment-provider agnostic).
 *
 * Everything about WHAT a school owes and WHAT a successful payment does lives
 * here, so the payment provider (Paystack today, Bachs next) only has to:
 *   1. call `quoteBilling()` to get the amount to charge, and
 *   2. call `applyBillingPayment()` once the provider confirms the money.
 *
 * Kinds of payment:
 *   licence         the one flat one-time licence (same price for every school)
 *   management_fee  annual fee from year 2 (hosting, updates, AI/SMS/WhatsApp),
 *                   priced by school size (real pupil count)
 */
import { createServerFn } from "@tanstack/react-start";
import { requireAuth } from "./auth-guard.server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import {
  FOUNDING_LICENCE_PRICE,
  INCLUDED_SUPPORT_MONTHS,
  LICENCE_PRICE,
  MANAGEMENT_FEE_PERIOD_MONTHS,
  tierForPupilCount,
  tierInfo,
  type PricingTier,
} from "./pricing";

export type BillingKind = "licence" | "management_fee";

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

function maxTier(a: PricingTier, b: PricingTier): PricingTier {
  return tierRank(a) >= tierRank(b) ? a : b;
}

export function addMonths(base: Date, months: number): Date {
  const d = new Date(base);
  d.setMonth(d.getMonth() + months);
  return d;
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** The school's real pupil count and the size tier it implies. */
export async function sizeTierFor(
  sb: SupabaseClient,
  schoolId: string,
): Promise<{ pupils: number; tier: PricingTier }> {
  const { count } = await sb
    .from("pupils")
    .select("id", { count: "exact", head: true })
    .eq("school_id", schoolId);
  const pupils = count ?? 0;
  return { pupils, tier: tierForPupilCount(pupils).name };
}

/**
 * Work out what the school should be charged. The amount is ALWAYS computed
 * here from server-side data — the browser only says which school is paying.
 *
 * `requestedPlan` is only a hint for the first licence (e.g. the tier chosen
 * at registration). The management-fee tier is the LARGER of the tier already
 * assigned to the school and the tier implied by its real pupil count, so a
 * growing school's fee rises automatically and can't be dodged by lying.
 */
export async function quoteBilling(
  sb: SupabaseClient,
  schoolId: string,
  requestedPlan: PricingTier | null,
): Promise<BillingQuote> {
  const [{ data: sub }, { data: school }, size] = await Promise.all([
    sb
      .from("subscriptions")
      .select("plan,licence_paid_at")
      .eq("school_id", schoolId)
      .maybeSingle(),
    sb.from("schools").select("plan,founding_member").eq("id", schoolId).maybeSingle(),
    sizeTierFor(sb, schoolId),
  ]);

  const founding = school?.founding_member === true;
  const licencePaid = !!sub?.licence_paid_at;
  const rawPlan = sub?.plan ?? school?.plan ?? null;
  const assigned: PricingTier | null = rawPlan ? (tierInfo(rawPlan)?.name ?? null) : null;

  if (assigned === "Custom") {
    return {
      ok: false,
      error: "Custom plans are quoted individually. Please contact support to arrange payment.",
    };
  }

  // The tier this school should be billed at: never below what was assigned
  // (or requested) and never below what its pupil count says.
  const hint = requestedPlan && PAID_TIERS.includes(requestedPlan) ? requestedPlan : null;
  const base: PricingTier =
    assigned && PAID_TIERS.includes(assigned) ? assigned : (hint ?? "Starter");
  const plan = maxTier(maxTier(base, hint ?? base), size.tier);

  if (!licencePaid) {
    return {
      ok: true,
      kind: "licence",
      plan,
      amountNaira: founding ? FOUNDING_LICENCE_PRICE : LICENCE_PRICE,
      founding,
    };
  }

  const fee = tierInfo(plan)?.managementFee ?? 0;
  return { ok: true, kind: "management_fee", plan, amountNaira: fee, founding };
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
      plan: input.plan,
      status: "active",
      current_period_end: newEnd,
      renews_on: newEnd,
      suspended_at: null,
      grace_until: null,
    };
    event = "management_fee_paid";
  } else {
    return { ok: false, error: "Unknown billing kind." };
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

  await sb
    .from("schools")
    .update({ plan: input.plan })
    .eq("id", input.schoolId)
    .then(() => undefined, () => undefined);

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
  /** One-time licence price this school pays (founding discount applied). */
  licencePrice: number;
  /** Tier this school is billed at (assigned tier or its pupil count, whichever is larger). */
  billedTier: PricingTier | null;
  /** Real number of pupils on the platform. */
  pupilCount: number;
  /** Annual management fee for the billed tier. */
  managementFee: number;
  /** End of the included / paid support year (ISO date) or null. */
  supportEndsOn: string | null;
  /** When the licence was first paid (ISO) or null. */
  licencePaidAt: string | null;
  /** What the school has paid SchoolPay Lite, newest first. */
  history: { date: string; label: string; amountKobo: number }[];
};

/** What the billing page needs to show the right prices. */
export const getBillingSummary = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string }) => input)
  .handler(async ({ data }): Promise<BillingSummary> => {
    const auth = await requireAuth();
    if (!auth.ok || (auth.user.schoolId !== data.schoolId && auth.user.role !== "super_admin")) {
      throw new Error("Not allowed.");
    }
    const sb = svcClient();
    const { data: hist } = await sb
      .from("payments")
      .select("paid_at,created_at,amount_kobo,payment_type,status")
      .eq("school_id", data.schoolId)
      .is("pupil_id", null)
      .eq("status", "success")
      .order("created_at", { ascending: false })
      .limit(20);
    const [{ data: sub }, { data: school }, quote, size] = await Promise.all([
      sb
        .from("subscriptions")
        .select("licence_paid_at,current_period_end")
        .eq("school_id", data.schoolId)
        .maybeSingle(),
      sb.from("schools").select("founding_member").eq("id", data.schoolId).maybeSingle(),
      quoteBilling(sb, data.schoolId, null),
      sizeTierFor(sb, data.schoolId),
    ]);
    const founding = school?.founding_member === true;
    const billedTier = quote.ok ? quote.plan : null;
    return {
      ok: true,
      founding,
      licencePaid: !!sub?.licence_paid_at,
      licencePrice: founding ? FOUNDING_LICENCE_PRICE : LICENCE_PRICE,
      billedTier,
      pupilCount: size.pupils,
      managementFee: billedTier ? (tierInfo(billedTier)?.managementFee ?? 0) : 0,
      supportEndsOn: sub?.current_period_end ?? null,
      licencePaidAt: sub?.licence_paid_at ?? null,
      history: ((hist ?? []) as any[]).map((h) => ({
        date: h.paid_at ?? h.created_at,
        label: h.payment_type === "ai_premium" ? "Premium AI (1 year)" : "Licence / management fee",
        amountKobo: h.amount_kobo,
      })),
    };
  });
