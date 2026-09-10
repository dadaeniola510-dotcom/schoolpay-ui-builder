/**
 * Subscription lifecycle state machine (server-only).
 *
 * There is no long-running cron worker in this environment, so the trial /
 * late-payment state is evaluated *lazily*: every time a dashboard or payment
 * page reads the subscription, this module recomputes the effective status from
 * the dates and writes any transition back to the `subscriptions` table. This
 * means the school's access state is always correct without manual intervention.
 *
 * States:  trial -> payment_required (past due) -> grace -> suspended
 *          a successful payment -> active (and trial ended)
 *
 * Data is NEVER deleted: suspension only flips a status flag.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { tierInfo, type PricingTier } from "./pricing";

const TRIAL_DAYS = 14;
const GRACE_DAYS = 7;

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

export type SubState =
  | "trial"
  | "payment_required"
  | "grace"
  | "suspended"
  | "active";

export type SubscriptionStateResult = {
  ok: true;
  status: SubState;
  plan: PricingTier | null;
  daysRemaining: number;       // days until trial ends (trial) or grace ends
  trialEndsAt: string | null;
  graceEndsAt: string | null;
  renewsOn: string | null;
  canUseApp: boolean;          // false only when fully suspended
  message: string | null;
};

function addDays(base: Date, days: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d;
}

/**
 * Evaluate + persist the subscription state for a school.
 * Safe whether or not migration 0002's columns exist (falls back to
 * schools.created_at for the trial start).
 */
export async function evaluateSubscriptionState(
  schoolId: string,
): Promise<SubscriptionStateResult> {
  const sb = svcClient();

  // Try the full column set (post-migration); fall back to minimal columns
  // (pre-migration) so this works before migration 0002 is applied.
  let sub: any = null;
  const { data: fullSub, error: fullErr } = await sb
    .from("subscriptions")
    .select("plan,status,renews_on,trial_start,trial_end,grace_until,current_period_end,suspended_at")
    .eq("school_id", schoolId)
    .maybeSingle();
  if (fullErr && /column.*does not exist|Could not find/i.test(fullErr.message)) {
    const { data: minSub } = await sb
      .from("subscriptions")
      .select("plan,status,renews_on")
      .eq("school_id", schoolId)
      .maybeSingle();
    sub = minSub;
  } else {
    sub = fullSub;
  }

  const { data: school } = await sb
    .from("schools")
    .select("created_at,plan,status")
    .eq("id", schoolId)
    .maybeSingle();

  const plan = ((sub?.plan ?? school?.plan ?? null) as PricingTier | null) ?? null;
  const now = new Date();

  // Free plan schools are always active and need no payment.
  if (plan && tierInfo(plan)?.price === 0) {
    return {
      ok: true,
      status: "active",
      plan,
      daysRemaining: 0,
      trialEndsAt: null,
      graceEndsAt: null,
      renewsOn: sub?.renews_on ?? null,
      canUseApp: true,
      message: "Free plan — no payment required.",
    };
  }

  // ACTIVE subscription: still inside the paid period?
  if (sub?.status === "active") {
    const periodEnd = sub.current_period_end
      ? new Date(sub.current_period_end)
      : sub.renews_on
        ? new Date(sub.renews_on)
        : null;
    if (!periodEnd || periodEnd > now) {
      return {
        ok: true,
        status: "active",
        plan,
        daysRemaining: periodEnd ? Math.ceil((periodEnd.getTime() - now.getTime()) / 86400000) : 0,
        trialEndsAt: null,
        graceEndsAt: null,
        renewsOn: sub?.renews_on ?? null,
        canUseApp: true,
        message: null,
      };
    }
    // Paid period lapsed → enter payment_required (grace) rather than suspend.
    const graceEnd = addDays(periodEnd, GRACE_DAYS);
    if (now <= graceEnd) {
      await persistTransition(sb, schoolId, "payment_required", sub?.status);
      return suspendedResult("payment_required", plan, now, periodEnd, graceEnd, sub?.renews_on ?? null);
    }
    await persistTransition(sb, schoolId, "suspended", sub?.status);
    return suspendedResult("suspended", plan, now, periodEnd, graceEnd, sub?.renews_on ?? null);
  }

  // TRIAL (or no subscription row yet) — 14-day window from creation.
  const trialStart = sub?.trial_start ? new Date(sub.trial_start) : school?.created_at ? new Date(school.created_at) : now;
  const trialEnd = sub?.trial_end ? new Date(sub.trial_end) : addDays(trialStart, TRIAL_DAYS);

  if (now <= trialEnd) {
    if (sub?.status !== "trial") await persistTransition(sb, schoolId, "trial", sub?.status);
    const daysRemaining = Math.max(0, Math.ceil((trialEnd.getTime() - now.getTime()) / 86400000));
    return {
      ok: true,
      status: "trial",
      plan,
      daysRemaining,
      trialEndsAt: trialEnd.toISOString(),
      graceEndsAt: null,
      renewsOn: sub?.renews_on ?? null,
      canUseApp: true,
      message: daysRemaining <= 3 ? `Trial ends in ${daysRemaining} day(s). Add a payment method to avoid disruption.` : null,
    };
  }

  // Trial expired → grace period, then suspension.
  const graceEnd = sub?.grace_until ? new Date(sub.grace_until) : addDays(trialEnd, GRACE_DAYS);
  if (now <= graceEnd) {
    const st = now > addDays(trialEnd, 0) && now <= graceEnd ? "payment_required" : "grace";
    await persistTransition(sb, schoolId, st, sub?.status);
    return suspendedResult(st, plan, now, trialEnd, graceEnd, sub?.renews_on ?? null);
  }

  // Fully suspended — data preserved, access restricted.
  await persistTransition(sb, schoolId, "suspended", sub?.status);
  return {
    ok: true,
    status: "suspended",
    plan,
    daysRemaining: 0,
    trialEndsAt: trialEnd.toISOString(),
    graceEndsAt: graceEnd.toISOString(),
    renewsOn: sub?.renews_on ?? null,
    canUseApp: false,
    message: "Subscription suspended after the grace period. Your data is safe — pay to restore access.",
  };
}

function suspendedResult(
  status: SubState,
  plan: PricingTier | null,
  now: Date,
  periodEnd: Date,
  graceEnd: Date,
  renewsOn: string | null,
): SubscriptionStateResult {
  const daysRemaining = Math.max(0, Math.ceil((graceEnd.getTime() - now.getTime()) / 86400000));
  return {
    ok: true,
    status,
    plan,
    daysRemaining,
    trialEndsAt: periodEnd.toISOString(),
    graceEndsAt: graceEnd.toISOString(),
    renewsOn,
    canUseApp: status !== "suspended",
    message:
      status === "suspended"
        ? "Subscription suspended after the grace period. Your data is safe — pay to restore access."
        : `Payment required. You have ${daysRemaining} day(s) of grace left before access is restricted.`,
  };
}

/** Write a status transition back to the subscriptions row (best-effort). */
async function persistTransition(
  sb: ReturnType<typeof svcClient>,
  schoolId: string,
  status: SubState,
  prev: string | undefined | null,
): Promise<void> {
  if (prev === status) return;
  const patch: Record<string, unknown> = { status, updated_at: new Date().toISOString() };
  if (status === "suspended") patch["suspended_at"] = new Date().toISOString();
  if (status === "active") patch["suspended_at"] = null;

  // Try full upsert (post-migration); fall back to minimal (pre-migration).
  const { error } = await sb.from("subscriptions").upsert(
    { school_id: schoolId, ...patch },
    { onConflict: "school_id" },
  );
  if (error && /column.*does not exist|Could not find/i.test(error.message)) {
    await sb.from("subscriptions").upsert(
      { school_id: schoolId, status },
      { onConflict: "school_id" },
    ).then(() => undefined, () => undefined);
  }

  await sb.from("subscription_events").insert({
    school_id: schoolId,
    event: status,
  }).then(() => undefined, () => undefined);
}

/** Client-callable wrapper for dashboards. */
export const getSubscriptionState = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string }) => input)
  .handler(async ({ data }): Promise<SubscriptionStateResult> => {
    return evaluateSubscriptionState(data.schoolId);
  });
