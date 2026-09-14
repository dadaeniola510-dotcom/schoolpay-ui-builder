/**
 * Single source of truth for pricing tiers. Used by the homepage Pricing
 * section, the registration plan selector, the Principal subscription-payment
 * page, and the Owner dashboard plan badge — so they can never disagree.
 *
 * Amounts are monthly, in naira. Founding School Program members get 50% off
 * the first 3 months, then the regular price unless price_locked.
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
  /** Regular monthly price (naira). 0 for Free. */
  price: number;
  /** Founding-program price (50% off) for the first 3 months. */
  foundingPrice: number;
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
    minPupils: 0,
    maxPupils: 50,
    highlights: ["Fee collection", "Payment reminders", "Pupil portal"],
  },
  {
    name: "Starter",
    pupils: "51 – 150 pupils",
    price: 12000,
    foundingPrice: 6000,
    minPupils: 51,
    maxPupils: 150,
    highlights: ["Everything in Free", "Attendance", "Report cards"],
  },
  {
    name: "Small",
    pupils: "151 – 400 pupils",
    price: 25000,
    foundingPrice: 12500,
    minPupils: 151,
    maxPupils: 400,
    highlights: ["Everything in Starter", "Principal's dashboard", "Payment Plans"],
  },
  {
    name: "Medium",
    pupils: "Up to 1,000 pupils",
    price: 45000,
    foundingPrice: 22500,
    minPupils: 401,
    maxPupils: 1000,
    highlights: ["Everything in Small", "Multi-class reporting", "Priority support"],
  },
  {
    name: "Large",
    pupils: "Over 1,000 pupils",
    price: 70000,
    foundingPrice: 35000,
    minPupils: 1001,
    maxPupils: null,
    highlights: ["Everything in Medium", "Tailored onboarding", "Dedicated account contact"],
  },
];

export const FOUNDING_SCHOOL_LIMIT = 15;
export const FREE_TIER_LIMIT = 10;

/** Custom Domain activation charges (naira). */
export const CUSTOM_DOMAIN_SETUP_FEE = 10000;
export const CUSTOM_DOMAIN_MONTHLY_FEE = 5000;

export function tierInfo(name: PricingTier): TierInfo | undefined {
  return PRICING_TIERS.find((t) => t.name === name);
}

/** Founding-program monthly price for a tier (first 3 months). */
export function foundingPrice(name: PricingTier): number {
  return tierInfo(name)?.foundingPrice ?? 0;
}

/** Regular monthly price for a tier. */
export function regularPrice(name: PricingTier): number {
  return tierInfo(name)?.price ?? 0;
}

export function formatNaira(value: number): string {
  return `₦${Math.round(value).toLocaleString("en-NG")}`;
}
