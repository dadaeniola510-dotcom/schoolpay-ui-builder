/**
 * Subscription lifecycle state machine (server-only).
 *
 * There is no long-running cron worker in this environment, so the trial /
 * late-payment state is evaluated *lazily*: every time a dashboard or payment
 * page reads the subscription, this module recomputes the effective status from
 * the dates and writes any transition back to the `subscriptions` table. This
 * means the school's access state is always correct without manual intervention.
 *
 * ONE-TIME LICENCE MODEL
 *   Before the licence is bought:
 *     trial -> payment_required (past due) -> grace -> suspended
 *   After the licence is bought (licence_paid_at set):
 *     active                 inside the support year (year 1 is included)
 *     active + notice        in the last MANAGEMENT_FEE_NOTICE_DAYS of the year
 *     management_due         support year over, annual management fee unpaid.
 *                            The school KEEPS its data and core features
 *                            (canUseApp = true) but premiumEnabled = false:
 *                            AI assistant, SMS, WhatsApp and updates pause
 *                            until the fee is paid.
 *
 * Data is NEVER deleted: suspension only flips a status flag.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { MANAGEMENT_FEE_NOTICE_DAYS, tierInfo, type PricingTier } from "./pricing";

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
  | "management_due"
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
  /** false when the annual management fee is overdue: AI, SMS, WhatsApp and updates pause. */
  premiumEnabled: boolean;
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
  let legacyColumns = false; // true when migrations 0002/0033 are not applied yet
  const { data: fullSub, error: fullErr } = await sb
    .from("subscriptions")
    .select("plan,status,renews_on,trial_start,trial_end,grace_until,current_period_end,suspended_at,licence_paid_at")
    .eq("school_id", schoolId)
    .maybeSingle();
  if (fullErr && /column.*does not exist|Could not find/i.test(fullErr.message)) {
    const { data: minSub } = await sb
      .from("subscriptions")
      .select("plan,status,renews_on")
      .eq("school_id", schoolId)
      .maybeSingle();
    sub = minSub;
    legacyColumns = true;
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

  // Legacy "free" rows (the Free tier no longer exists and cannot be chosen) are
  // grandfathered: always active, no payment required.
  if (String(plan ?? "").toLowerCase() === "free") {
    return {
      ok: true,
      status: "active",
      plan,
      daysRemaining: 0,
      trialEndsAt: null,
      graceEndsAt: null,
      renewsOn: sub?.renews_on ?? null,
      canUseApp: true,
      premiumEnabled: true,
      message: "Free plan — no payment required.",
    };
  }

  // LICENCE BOUGHT: inside the included / paid support year, or overdue.
  // (Before migration 0033 there is no licence_paid_at column, so an 'active'
  // row is treated as a bought licence rather than locking schools out.)
  const licencePaid = !!sub?.licence_paid_at || (legacyColumns && sub?.status === "active");
  if (licencePaid) {
    const periodEnd = sub.current_period_end
      ? new Date(sub.current_period_end)
      : sub.renews_on
        ? new Date(sub.renews_on)
        : null;
    const fee = plan ? (tierInfo(plan)?.managementFee ?? 0) : 0;
    const feeText = fee > 0 ? ` (₦${fee.toLocaleString("en-NG")}/year)` : "";

    if (!periodEnd || periodEnd > now) {
      const daysLeft = periodEnd ? Math.ceil((periodEnd.getTime() - now.getTime()) / 86400000) : 0;
      const nearEnd = periodEnd !== null && daysLeft <= MANAGEMENT_FEE_NOTICE_DAYS;
      return {
        ok: true,
        status: "active",
        plan,
        daysRemaining: daysLeft,
        trialEndsAt: null,
        graceEndsAt: null,
        renewsOn: sub?.renews_on ?? null,
        canUseApp: true,
        premiumEnabled: true,
        message: nearEnd
          ? `Your hosting, updates and support year ends in ${daysLeft} day(s). Pay the annual management fee${feeText} to keep AI, SMS and WhatsApp running.`
          : null,
      };
    }

    // Support year over and management fee unpaid: keep data + core features,
    // pause the premium services.
    await persistTransition(sb, schoolId, "management_due", sub?.status);
    return {
      ok: true,
      status: "management_due",
      plan,
      daysRemaining: 0,
      trialEndsAt: null,
      graceEndsAt: null,
      renewsOn: sub?.renews_on ?? null,
      canUseApp: true,
      premiumEnabled: false,
      message: `Your support year has ended. Your data and core features are safe. Pay the annual management fee${feeText} to restore AI, SMS, WhatsApp and updates.`,
    };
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
      premiumEnabled: true,
      message: daysRemaining <= 3 ? `Trial ends in ${daysRemaining} day(s). Buy your licence to avoid disruption.` : null,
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
    premiumEnabled: false,
    message: "Access paused after the grace period. Your data is safe — buy your licence to restore access.",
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
    premiumEnabled: status !== "suspended",
    message:
      status === "suspended"
        ? "Access paused after the grace period. Your data is safe — buy your licence to restore access."
        : `Licence payment required. You have ${daysRemaining} day(s) of grace left before access is restricted.`,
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
