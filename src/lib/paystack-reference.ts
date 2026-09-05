/**
 * Paystack transaction-reference generator (server-only).
 *
 * Paystack references must match `^[A-Za-z0-9-=._]+$` and be unique per
 * transaction. This helper guarantees both: it builds the reference from a
 * sanitized prefix + a base36 timestamp + a slice of a UUID, then strips any
 * character outside the allowed set so a stray space, slash or emoji can
 * never produce Paystack's "Invalid character in transaction reference" error.
 */
// Uses the cross-runtime Web Crypto API (globalThis.crypto.randomUUID),
// not node:crypto — this module is imported transitively by client code
// (payment-flow → paystack.server), so node:crypto would crash the browser.
/** Characters Paystack rejects in a transaction reference. */
const DISALLOWED = /[^A-Za-z0-9\-_.=]/g;

/**
 * Generate a unique, Paystack-safe transaction reference.
 * @param prefix short label e.g. "SPL", "SPL-SUB", "SPL-FEE"
 */
export function generatePaystackReference(prefix = "SPL"): string {
  const cleanPrefix = (prefix || "SPL").replace(DISALLOWED, "").toUpperCase() || "SPL";
  const ts = Date.now().toString(36);
  const uid = crypto.randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase();
  return `${cleanPrefix}-${ts}-${uid}`;
}

/** Strip disallowed characters from an arbitrary string before sending to Paystack. */
export function sanitizePaystackReference(ref: string): string {
  return (ref || "").replace(DISALLOWED, "");
}
