/**
 * Single source of truth for pricing tiers. Used by the homepage Pricing
 * section, the registration plan selector, the Principal subscription-payment
 * page, and the Owner dashboard plan badge — so they can never disagree.
 *
 * MODEL: one-time licence (not a monthly subscription).
 *   - `price` is the ONE-TIME LICENCE fee in naira, by pupil count.
 *   - Year 1 of hosting, updates and support is INCLUDED in the licence.
 *   - From year 2 an annual MANAGEMENT FEE (`managementFee`) keeps hosting,
 *     updates and the premium services (AI assistant, SMS, WhatsApp) running.
 *     If it is not paid the school keeps its data and core features, but the
 *     premium services and updates stop.
 *   - Founding School Program members (first 15 schools) get 30% off the
 *     licence (`foundingPrice`) and their management fee is price-locked.
 *
 * NOTE: field names `price` / `foundingPrice` are kept (instead of renamed to
 * licencePrice) so existing imports keep working; they now mean licence fees.
 */

export type PricingTier =
  | "Free"
  | "Starter"
  | "Small"
  | "Medium"
  | "Large"
  | "Custom";

export type TierInfo = {
  name: PricingTier;
  pupils: string;
  /** One-time licence fee (naira). 0 for Free. */
  price: number;
  /** Founding-program licence fee (30% off). */
  foundingPrice: number;
  /** Annual management fee (naira) charged from year 2. 0 for Free. */
  managementFee: number;
  /** Lower pupil bound for display. */
  minPupils: number;
  /** Upper pupil bound, or null for "over". */
  maxPupils: number | null;
  highlights: string[];
};

export const PRICING_TIERS: TierInfo[] = [
  {
    name: "Free",
    pupils: "Up to 50 pupils",
    price: 0,
    foundingPrice: 0,
    managementFee: 0,
    minPupils: 0,
    maxPupils: 50,
    highlights: ["Fee collection", "Payment reminders", "Pupil portal"],
  },
  {
    name: "Starter",
    pupils: "51 – 150 pupils",
    price: 150000,
    foundingPrice: 105000,
    managementFee: 15000,
    minPupils: 51,
    maxPupils: 150,
    highlights: ["Everything in Free", "Attendance", "Report cards"],
  },
  {
    name: "Small",
    pupils: "151 – 400 pupils",
    price: 300000,
    foundingPrice: 210000,
    managementFee: 30000,
    minPupils: 151,
    maxPupils: 400,
    highlights: ["Everything in Starter", "Principal's dashboard", "Payment Plans"],
  },
  {
    name: "Medium",
    pupils: "Up to 1,000 pupils",
    price: 600000,
    foundingPrice: 420000,
    managementFee: 60000,
    minPupils: 401,
    maxPupils: 1000,
    highlights: ["Everything in Small", "Multi-class reporting", "Priority support"],
  },
  {
    name: "Large",
    pupils: "Over 1,000 pupils",
    // "From" price — larger schools are quoted individually above this.
    price: 1000000,
    foundingPrice: 700000,
    managementFee: 100000,
    minPupils: 1001,
    maxPupils: null,
    highlights: ["Everything in Medium", "Tailored onboarding", "Dedicated account contact"],
  },
];

export const FOUNDING_SCHOOL_LIMIT = 15;
export const FREE_TIER_LIMIT = 10;

/** Founding School Program discount on the one-time licence (30%). */
export const FOUNDING_DISCOUNT_PERCENT = 30;

/** Months of hosting, updates and support included with the licence. */
export const INCLUDED_SUPPORT_MONTHS = 12;

/** Days after the support year ends during which everything keeps working
 *  while the school is reminded to pay the annual management fee. */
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
