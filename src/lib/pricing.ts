/**
 * Single source of truth for pricing. Used by the homepage Pricing section, the
 * registration plan selector, the billing page and the owner dashboard — so
 * they can never disagree.
 *
 * MODEL: ONE flat one-time licence for every school, size-based annual fee.
 *   - `LICENCE_PRICE` is the one-time licence, the SAME for every school.
 *   - Year 1 of hosting, updates and support is INCLUDED in the licence.
 *   - From year 2 an annual MANAGEMENT FEE keeps hosting, updates and the
 *     premium services (AI assistant, SMS, WhatsApp) running. The fee grows
 *     with school size because those running costs grow with pupil numbers.
 *     If it is not paid the school keeps its data and core features, but the
 *     premium services and updates pause.
 *   - Founding School Program members (first 15 schools) get 30% off the
 *     licence and their management fee is price-locked.
 *   - There is NO free tier. (Old rows with plan "free" are grandfathered by
 *     the lifecycle code but can no longer be chosen anywhere.)
 *
 * A school's size tier comes from its real pupil count (see
 * licence-billing.server.ts), never from what the school claims.
 */

export type PricingTier = "Starter" | "Small" | "Medium" | "Large" | "Custom";

/** One-time licence fee (naira), identical for every school. */
export const LICENCE_PRICE = 250000;

/** Founding School Program discount on the one-time licence (30%). */
export const FOUNDING_DISCOUNT_PERCENT = 30;

/** Licence fee for founding schools. */
export const FOUNDING_LICENCE_PRICE = Math.round(
  LICENCE_PRICE * (1 - FOUNDING_DISCOUNT_PERCENT / 100),
);

export type TierInfo = {
  name: PricingTier;
  pupils: string;
  /** One-time licence fee (naira) — same for every tier. */
  price: number;
  /** Founding-program licence fee. */
  foundingPrice: number;
  /** Annual management fee (naira) charged from year 2, by school size. */
  managementFee: number;
  /** Lower pupil bound for display. */
  minPupils: number;
  /** Upper pupil bound, or null for "over". */
  maxPupils: number | null;
};

export const PRICING_TIERS: TierInfo[] = [
  {
    name: "Starter",
    pupils: "Up to 150 pupils",
    price: LICENCE_PRICE,
    foundingPrice: FOUNDING_LICENCE_PRICE,
    managementFee: 40000,
    minPupils: 0,
    maxPupils: 150,
  },
  {
    name: "Small",
    pupils: "151 – 400 pupils",
    price: LICENCE_PRICE,
    foundingPrice: FOUNDING_LICENCE_PRICE,
    managementFee: 80000,
    minPupils: 151,
    maxPupils: 400,
  },
  {
    name: "Medium",
    pupils: "401 – 1,000 pupils",
    price: LICENCE_PRICE,
    foundingPrice: FOUNDING_LICENCE_PRICE,
    managementFee: 150000,
    minPupils: 401,
    maxPupils: 1000,
  },
  {
    name: "Large",
    pupils: "Over 1,000 pupils",
    price: LICENCE_PRICE,
    foundingPrice: FOUNDING_LICENCE_PRICE,
    // "From" price — larger schools are quoted individually above this.
    managementFee: 250000,
    minPupils: 1001,
    maxPupils: null,
  },
];

/** The size tier for a pupil count. */
export function tierForPupilCount(pupils: number): TierInfo {
  const n = Math.max(0, Math.floor(pupils || 0));
  return (
    PRICING_TIERS.find((t) => t.maxPupils === null || n <= t.maxPupils) ??
    PRICING_TIERS[PRICING_TIERS.length - 1]!
  );
}

export const FOUNDING_SCHOOL_LIMIT = 15;

/** Months of hosting, updates and support included with the licence. */
export const INCLUDED_SUPPORT_MONTHS = 12;

/** Days before the support year ends during which the school is reminded to
 *  pay the annual management fee (everything keeps working). */
export const MANAGEMENT_FEE_NOTICE_DAYS = 14;

/** Months covered by each annual management fee payment. */
export const MANAGEMENT_FEE_PERIOD_MONTHS = 12;

/**
 * Custom Domain activation charges (naira).
 * TODO(pricing): still a monthly fee — decide whether to convert it to
 * one-time / annual to match the new licence model.
 */
export const CUSTOM_DOMAIN_SETUP_FEE = 10000;
export const CUSTOM_DOMAIN_MONTHLY_FEE = 5000;

/** Case-insensitive: plans are stored as "small" in some older rows. */
export function tierInfo(name: PricingTier | string): TierInfo | undefined {
  const key = String(name ?? "").toLowerCase();
  return PRICING_TIERS.find((t) => t.name.toLowerCase() === key);
}

/** Founding-program one-time licence price for a tier. */
export function foundingPrice(name: PricingTier): number {
  return tierInfo(name)?.foundingPrice ?? 0;
}

/** Regular one-time licence price for a tier. */
export function regularPrice(name: PricingTier): number {
  return tierInfo(name)?.price ?? 0;
}

/** Annual management fee (from year 2) for a tier. */
export function managementFee(name: PricingTier): number {
  return tierInfo(name)?.managementFee ?? 0;
}

export function formatNaira(value: number): string {
  return `₦${Math.round(value).toLocaleString("en-NG")}`;
}

/* ------------------------------------------------------------------ */
/* Itemised management fee: what the school is actually paying for     */
/* ------------------------------------------------------------------ */

/** Each line of the annual management fee, with its share of the total. */
export const MANAGEMENT_FEE_LINES: { key: string; label: string; detail: string; share: number }[] = [
  { key: "hosting", label: "Hosting and database", detail: "The servers and database that keep your school's portal online, fast and available 24/7.", share: 0.3 },
  { key: "backup", label: "Daily backups and security", detail: "Automatic daily backups of every record, encrypted storage and protection of pupil data.", share: 0.2 },
  { key: "support", label: "Technical support", detail: "Help from our team by phone, WhatsApp or email when something does not work.", share: 0.25 },
  { key: "updates", label: "Updates and improvements", detail: "New features and fixes as they are released, at no extra cost.", share: 0.15 },
  { key: "ai", label: "AI assistant (free models)", detail: "The study and teaching assistant for pupils and staff, running on free AI models.", share: 0.1 },
];

/** Optional yearly add-on: the AI assistant on faster, higher-quality paid models. */
/** One flat yearly price for every school, whatever its size. */
export const AI_PREMIUM_YEARLY = 50000;
export const AI_PREMIUM_FEE: Record<string, number> = {
  Starter: AI_PREMIUM_YEARLY,
  Small: AI_PREMIUM_YEARLY,
  Medium: AI_PREMIUM_YEARLY,
  Large: AI_PREMIUM_YEARLY,
};

export type FeeLine = { key: string; label: string; detail: string; amount: number };

/** Splits a tier's management fee into its lines; amounts add up exactly to the fee. */
export function feeBreakdown(tierName: string): { total: number; lines: FeeLine[]; aiPremium: number } {
  const info = tierInfo(tierName) ?? PRICING_TIERS[0]!;
  const total = info.managementFee;
  let used = 0;
  const lines = MANAGEMENT_FEE_LINES.map((l, i) => {
    const amount =
      i === MANAGEMENT_FEE_LINES.length - 1 ? total - used : Math.round((total * l.share) / 500) * 500;
    used += amount;
    return { key: l.key, label: l.label, detail: l.detail, amount };
  });
  return { total, lines, aiPremium: AI_PREMIUM_FEE[info.name] ?? 0 };
}

/* ------------------------------------------------------------------ */
/* Custom quote: one calculation used everywhere a price is shown      */
/* ------------------------------------------------------------------ */

export type Quote = {
  pupils: number;
  tier: TierInfo;
  founding: boolean;
  licence: number;
  foundingDiscount: number;
  licenceDue: number;
  aiPremium: number;
  yearOneTotal: number;
  management: { total: number; lines: FeeLine[] };
  yearTwoTotal: number;
};

/** The price for a school of `pupils` pupils. Sizes come from the real pupil count. */
export function buildQuote(input: { pupils: number; premiumAi?: boolean; founding?: boolean }): Quote {
  const pupils = Math.max(0, Math.floor(input.pupils || 0));
  const tier = tierForPupilCount(pupils);
  const founding = input.founding !== false;
  const licence = LICENCE_PRICE;
  const licenceDue = founding ? FOUNDING_LICENCE_PRICE : LICENCE_PRICE;
  const aiPremium = input.premiumAi ? AI_PREMIUM_YEARLY : 0;
  const fb = feeBreakdown(tier.name);
  return {
    pupils,
    tier,
    founding,
    licence,
    foundingDiscount: licence - licenceDue,
    licenceDue,
    aiPremium,
    yearOneTotal: licenceDue + aiPremium,
    management: { total: fb.total, lines: fb.lines },
    yearTwoTotal: fb.total + aiPremium,
  };
}
