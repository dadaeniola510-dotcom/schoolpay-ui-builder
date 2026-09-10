# SchoolPay Lite — Frontend Merge Notes

This app combines six independently-built Lovable projects into one TanStack
Start application. No visual design was changed — this was a structural
merge only.

## Source projects merged
| Project | Contributed |
|---|---|
| `schoolpay-ui-builder-main` | Base app shell, router, Admin, Owner, Principal, Finance |
| `schoolpay-foundation-design-main` | Public homepage, `/login`, `/register-school` |
| `super-admin-suite-main` | Super Admin, `/staff-login`, `/waiting-room` |
| `parent-portal-ui-main` | Parent dashboard |
| `student-hub-main` | Student dashboard |
| `school-teacher-hub-main` | Teacher dashboard |

`schoolpay-ui-builder-main` was used as the base since it had the fullest
scaffold (router, server entry, four dashboards already wired together).

## What was deduplicated
- **`components/ui/*`** (shadcn primitives, 46 files) — byte-identical across
  all six projects. Kept one copy.
- **`lib/utils.ts`, `lib/error-capture.ts`, `lib/error-page.ts`,
  `lib/lovable-error-reporting.ts`, `hooks/use-mobile.tsx`** — byte-identical
  scaffold files across all six projects. Kept one copy.
- **Placeholder `index.tsx`** — five of the six projects still had Lovable's
  unbuilt "your app will live here" placeholder as their home route. Only
  `schoolpay-foundation-design-main`'s `index.tsx` (the real marketing
  homepage) was kept.
- **`waiting-room.tsx`** — both `schoolpay-foundation-design-main` (87 lines)
  and `super-admin-suite-main` (159 lines, all three pending/approved/
  rejected states) had a version. The fuller `super-admin-suite-main`
  version was kept.
- **`package.json` / build config** — identical dependency sets across all
  six projects, so no version conflicts to resolve.

## Known duplication that was intentionally NOT collapsed
Several projects independently built their own `VerifiedBadge` component
with **different, incompatible prop APIs** (different `tone` enums, sizes,
viewBoxes, and an optional `animateCheck`/`label` prop on some but not
others). Forcing these into one shared component would have meant rewriting
every call site's props — which risks changing visual output and goes
beyond a structural merge. Instead, each variant was kept and renamed to a
unique path so every existing call site works unmodified:

| File | Used by |
|---|---|
| `components/brand/VerifiedBadge.tsx` | Admin, Owner, Principal, Finance (base) |
| `components/brand/VerifiedBadgeHome.tsx` | Homepage, `/login` |
| `components/brand/VerifiedBadgeSuperAdmin.tsx` | Super Admin, `/waiting-room` |
| `components/VerifiedBadgeStudent.tsx` | Student dashboard |
| `components/VerifiedBadgeTeacher.tsx` | Teacher dashboard |
| `components/parent/primitives.tsx` (local `VerifiedBadge`) | Parent dashboard (self-contained, no rename needed) |

Same treatment for `TiltCard`: `components/motion/TiltCard.tsx` (homepage)
and `components/TiltCardStudent.tsx` (Student, renamed from a colliding
`TiltCard.tsx`) — kept separate, both used as originally built.

**Recommended follow-up (not done here, since it changes behavior, not just
structure):** once everything is wired to real data, consolidate these into
one `VerifiedBadge` with a superset prop API. Flagging it here so it isn't
lost.

## Design tokens (`src/styles.css`)
Each of the six projects had generated its own `styles.css` with the *same*
six brand colors but different CSS variable names (e.g. `--navy`,
`--ink-navy`, and `--ink` all meant the same `#12213B`). Rather than edit
every component's className, one canonical `styles.css` was written that:
- Defines the six brand colors once, as the single source of truth.
- Aliases every naming convention found (`--navy`, `--ink-navy`, `--ink`,
  `--gold`, `--brass`, `--brass-gold`, `--emerald`, `--deep-emerald`, etc.)
  to those canonical values, both as bare `:root` variables (for components
  that use `var(--gold)` directly in inline styles) and as `--color-*`
  Tailwind theme aliases (for components using Tailwind utility classes).
- Ports every custom `@utility`/`@keyframes` block that was actually
  referenced by a component (`surface-card`, `tilt-scene`, `tilt-inner`,
  `card-elevate`, `hairline`, `rule-brass`, `spl-reveal`, `animate-check-draw`,
  `animate-load-in`, etc.) — verified by grepping actual usage in the merged
  component files, not just copied wholesale.

This was the highest-risk part of the merge (a missed alias silently drops a
color or animation with no build error) and was verified by extracting every
`var(--x)` reference used anywhere in the merged `src/` and confirming each
resolves to a defined variable.

## Verification performed
- Every `import ... from` path (relative and `@/` alias) in every `.ts`/`.tsx`
  file was checked to resolve to a real file on disk. Confirmed clean.
- Every `var(--x)` reference in component/route files was checked against
  `styles.css` definitions. Confirmed clean (remaining unresolved names are
  Radix-UI-injected or component-scoped custom properties, which don't need
  a `:root` definition).
- Route inventory confirmed against the original build plan: homepage,
  `/login`, `/register-school`, `/staff-login`, `/waiting-room`, and all
  eight dashboards (Admin, Super Admin, Owner, Principal, Finance, Teacher,
  Student, Parent) are present exactly once each.

## What this merge does NOT include
This is a **frontend-only** merge. All eight dashboards still run on mock
data. The Supabase database (36 tables, RLS, storage buckets, triggers,
`link_signup_role()`) already exists live and is ready to be connected —
see the accompanying Lovable prompt for that next step.

## Backend automation added directly to Supabase (post-merge)

Verified live in the connected Supabase project (`npkbmlfbkkuezmwznorn`):

- **`report-card-pdfs` storage bucket** — tenant-scoped read/write policies,
  same pattern as `payment-receipts`.
- **`report_cards.pdf_url`** and **`payments.receipt_pdf_url`** columns added.
- **Billing/trial automation** — `run_daily_billing_maintenance()`, scheduled
  via `pg_cron` (`daily-billing-maintenance`, runs 01:00 daily, confirmed
  active). Expires trials past `trial_ends_at` (skips Free tier), and reverts
  `promo_applied` once `promo_ends_at` passes unless `price_locked = true`.
  This is fully live — nothing further needed to activate it.

**Not deployed — blocked by a Supabase Edge Function approval gate on the
assistant's connection** (not a code problem; the function below is written
and correct, just not pushed):

- `supabase/functions/generate-report-card-pdf/index.ts` — complete, ready to
  deploy. Generates a branded report-card PDF (matching the site's navy/gold
  palette) from `report_cards` + `report_card_scores` + `trait_ratings` +
  `attendance`, uploads it to `report-card-pdfs`, and writes the path to
  `report_cards.pdf_url`. Deploy with `supabase functions deploy
  generate-report-card-pdf` or via Lovable's Supabase integration.

Still fully outstanding (need Edge Functions + external provider keys before
any code can be written against them):
- Paystack (subaccount creation, checkout, webhook) — needs Paystack API keys.
- SMS/WhatsApp reminders + absence alerts — needs a provider (Termii or
  Africa's Talking) API key.
- Custom domain one-time + recurring payment — needs Paystack keys (reuses
  the same integration once built).
- AI-generated homepage, real AI Study Assistant — use Lovable's built-in AI
  integration; not something buildable from the Supabase side.

## Bring-your-own Termii + Help Videos (schema, verified live)

- `reminder_settings` gained `termii_api_key`, `termii_sender_id`,
  `termii_connected` — deliberately placed on `reminder_settings` (not
  `schools`) since that table is already RLS-scoped to school management
  only; the `schools` table is also readable by Finance/Teacher, which would
  have over-exposed a school's own Termii credentials to roles that don't
  need them.
- New table `help_videos` (id, title, description, video_url, topic_tag,
  display_order, created_by, created_at) — readable by anyone (including
  unauthenticated visitors, since the registration flow's CAC/MOE help video
  needs to work before an account exists), writable by Super Admin only.

Both confirmed live via direct query. UI (Connect SMS Provider card, tier
nudge banner, Training Videos admin section, inline video triggers) and the
reminder-sending fallback logic are Lovable's next step — see prompt below.
