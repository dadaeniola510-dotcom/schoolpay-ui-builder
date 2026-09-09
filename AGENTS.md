<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — it rewrites history on Lovable's side and the user
> will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

# Base44 dev environment

This is a TanStack Start (Vite + React SSR) app using **Bun** as its package
manager, backed by **Supabase** (Postgres + Auth + Storage) and **Paystack** for
payments. All dashboard data is fetched live from Supabase via the hooks in
`src/lib/supabase-data.ts`. No mock data remains.

## Running it

```
docker compose -f docker-compose.base44.yml up -d
```

- The `oven/bun:1-debian` image bind-mounts the repo at `/app` and runs
  `bun install --frozen-lockfile && bun run dev --host 0.0.0.0`.
- The Lovable Vite config (`@lovable.dev/vite-tanstack-config`) pins the dev
  server to **port 8080** via its sandbox detection, so the compose maps host
  port **3000 → container 8080**. Do not "fix" this to 3000:3000.
- `vite.config.ts` sets `server.allowedHosts: true` so the preview's external
  proxy hostname is accepted (Vite otherwise 403s unknown hosts). This is
  required for the Base44 preview; keep it.
- Live reload is active — edits to `src/` hot-reload without a rebuild.

## Verifying

- `curl -sf -H "Host: external-preview.example.com" http://localhost:3000/`
  must return 200 with SSR HTML referencing `/src/...` paths (live source, not
  a prebuilt bundle).
- Routes live under `src/routes/` (Admin `/admin`, Owner `/dashboard/owner`,
  Finance `/finance`, Principal `/principal`, Teacher `/teacher`, Student `/student`,
  Super-Admin `/dashboard/super-admin`). The homepage is `/`.
- Supabase env vars (`SUPABASE_URL`, `SUPABASE_ANON_KEY`) are injected into the
  client bundle via Vite `define` in `vite.config.ts` — they must use dot notation
  (`process.env.VAR`) not bracket notation, or the replacement won't fire.
- `PAYSTACK_SECRET_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are server-only (used in
  `*.server.ts` files); they are never shipped to the browser.
- Utility functions (grading, formatting) live in `src/lib/dashboard-utils.ts`.

## Database Migrations

**CRITICAL:** The migrations in `supabase/migrations/` must be applied to the
live Supabase database for fee management, communication settings, subscription
lifecycle, and payment accounts to work. A combined file is at
`supabase/APPLY_ALL_MIGRATIONS.sql` — run it in the Supabase SQL Editor.

Without the migrations:
- `principal_fee_access` column is missing → Owner's fee-access toggle fails
- `sms_config` / `email_config` / `whatsapp_config` tables missing → comms config can't save
- Subscription lifecycle columns missing → trial/grace/suspension won't persist
- `schools.paystack_subaccount_code` etc. missing → payment account can't save
- `teacher_subjects` table missing → teacher-subject assignments fall back to app_metadata
- `admin` enum value missing → creating admin accounts will fail

## RLS multi-tenant isolation (VERIFIED 2026-09-09)

Migration `supabase/migrations/0007_isolate_core_tables_rls.sql` is applied live
and replaces the former blanket `auth_read`/`auth_write` (`USING true` / `WITH
CHECK true`) on the 7 core tables with school-scoped policies. Every policy
requires a `user_roles` row whose `school_id` matches the row's `school_id`.

- All 7 tables (pupils, classes, invoices, payments, homework, subjects,
  houses) carry a **direct `school_id`** — no indirect joins.
- pupils/invoices/payments have **separate parent/student narrowing**
  (parents see only their linked children; students only their own record);
  classes/homework/subjects/houses are readable by any school member.
- DB role enum is **`finance`** (not `finance_staff`, which was a 0006 typo).
- Writes are server-side (service role, bypasses RLS); the FOR-ALL write
  policies close the direct-client-write hole without affecting the app.
- Verified with `verify-rls-isolation.mjs`: principal on `ad26bd12` sees
  1 pupil / 16 classes / 3 payments (own school only); a throwaway principal on
  `02e4c3d2` (created as `rls-test-*@b44test.edu`) sees its own 1 pupil / 4
  classes / 1 invoice — mutually isolated. Throwaway account may be deleted.
- NOTE: the behavioral test must be run AFTER the migration is fully applied —
  an early run returned full-DB totals (a race, not a bypass). The test uses the
  anon key + the user's session JWT (service role only for the baseline).
- FOLLOW-UP (low priority): `homework_school_read` does not filter `published`;
  draft visibility is enforced client-side only, so a parent/student could read
  draft homework via a direct query. Add a `published` check in a later pass.

## Test accounts (ogadap school)

Passwords were reset to `Test1234!` for verification:
- Principal: dadaeniola921@gmail.com
- Finance: austinsapa@gmail.com
- Owner: dadaeniola510@gmail.com
- Super Admin: avenixlabsadmin@gmail.com

NOTE: `micandretutors@gmail.com` is NOT a teacher on ogadap as previously
recorded — it has a `principal` role on school `924f7538`. There is currently no
real teacher account with a known password; throwaway teachers
(`teacher-hw-*@b44test.edu` / `Test1234!`) are created for homework-flow tests.
For the homework draft/publish test (2026-09-09): a throwaway teacher on ad26bd12
created "Draft Visibility Test" (Creche) as a draft — student-view (the exact
`published=true` client query) returned 0 rows; after publishing it returned 1.

## Key architecture notes

- All privileged server functions in `src/lib/*.server.ts` call `requireAuth()` /
  `requireFeeManager()` / `requireSchoolAdmin()` / `requireCommsAdmin()` to verify
  the caller's identity, role, and school_id — preventing cross-school access.
- Server functions read the request via `getRequest()` from
  `@tanstack/react-start/server` — `getRequestEvent()` does NOT exist in this
  TanStack Start version and silently breaks every guarded action.
- supabase-js stores sessions in localStorage (unreadable server-side), so
  `AuthProvider` mirrors the access token into the `spl-auth-token` cookie
  (`syncAuthCookie` in `src/lib/auth-context.tsx`); server-fn POSTs are
  same-origin so the cookie reaches `requireAuth()`.
- Every dashboard route must mount `<Toaster />` — `toast.error`/`toast.success`
  are the ONLY feedback on many actions; a route without it makes failures look
  like silent no-ops (this bit `/dashboard/super-admin` once).
- Paystack transaction references are generated via `generatePaystackReference()`
  in `src/lib/paystack-reference.ts` to ensure only `[A-Za-z0-9-_.=]` characters.
- Communication channel "Connected" status is only set after a real server-side
  test (SMTP verify, SMS provider HTTP check, WhatsApp Cloud API lookup).
