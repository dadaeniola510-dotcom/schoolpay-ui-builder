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

## Test accounts (ogadap school)

Passwords were reset to `Test1234!` for verification:
- Principal: dadaeniola921@gmail.com
- Finance: austinsapa@gmail.com
- Owner: dadaeniola510@gmail.com
- Teacher: micandretutors@gmail.com
- Super Admin: avenixlabsadmin@gmail.com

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
