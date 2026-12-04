-- =============================================================================
-- Migration 0033: One-time licence pricing model.
--
-- SchoolPay moves from monthly subscriptions to:
--   * a ONE-TIME LICENCE fee (by pupil count)
--   * year 1 of hosting / updates / support INCLUDED
--   * an ANNUAL MANAGEMENT FEE from year 2
--
-- Reuses existing columns where possible:
--   subscriptions.current_period_end = end of the included / paid support year
--   subscriptions.renews_on          = same date (kept for older UI code)
--   payments.payment_type            = still 'subscription' (revenue reports
--                                      keep working); the kind of payment
--                                      (licence / management_fee / upgrade)
--                                      is recorded in subscription_events.detail
--
-- New columns:
--   subscriptions.licence_paid_at  - when the one-time licence was paid.
--                                    NULL = licence not bought yet (trial /
--                                    payment_required / suspended flow).
--   schools.founding_member        - Founding School Program flag. Decides the
--                                    30%-off licence price SERVER-SIDE (the
--                                    client can no longer pick it).
--
-- Safe to re-run. Does not delete data.
-- =============================================================================

ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS licence_paid_at timestamptz;
ALTER TABLE schools       ADD COLUMN IF NOT EXISTS founding_member boolean NOT NULL DEFAULT false;

-- Legacy schools that were already 'active' on a paid plan under the old
-- monthly model are treated as having bought their licence now, with a fresh
-- included support year, so nobody is suddenly locked out by the change.
UPDATE subscriptions
   SET licence_paid_at    = COALESCE(licence_paid_at, updated_at, now()),
       current_period_end = (now() + interval '12 months')::date,
       renews_on          = (now() + interval '12 months')::date
 WHERE status = 'active'
   AND licence_paid_at IS NULL
   AND lower(COALESCE(plan, '')) NOT IN ('free', '');

-- Founding flag: set manually per school until a Super Admin toggle exists:
--   UPDATE schools SET founding_member = true WHERE id = '<school uuid>';
