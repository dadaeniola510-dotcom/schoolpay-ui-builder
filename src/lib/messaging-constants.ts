/** Shared (browser + server) messaging constants. */
export const CATEGORIES = [
  { key: "fee_reminder", label: "Fee reminders", blurb: "Unpaid or part-paid fees." },
  { key: "payment_receipt", label: "Payment receipts", blurb: "Sent when a payment is confirmed." },
  { key: "absence", label: "Absence alerts", blurb: "When a pupil is marked absent." },
  { key: "results", label: "Results published", blurb: "When report cards are released." },
  { key: "announcement", label: "School announcements", blurb: "General notices to parents." },
] as const;
export type CategoryKey = (typeof CATEGORIES)[number]["key"];

/** Safe defaults: in-app always on; paid channels OFF until the owner opts in. */
export function defaultPrefs() {
  return CATEGORIES.map((c) => ({ category: c.key, in_app: true, sms: false, whatsapp: false }));
}

