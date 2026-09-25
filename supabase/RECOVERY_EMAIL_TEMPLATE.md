# Supabase Recovery Email Template

This file documents the exact email template that must be pasted into the
Supabase Dashboard so that **both** password-recovery methods work:

1. **8-digit OTP** — uses `{{ .Token }}`
2. **Email reset link** — uses `{{ .ConfirmationURL }}`

## Where to configure

**Supabase Dashboard → Authentication → Email Templates → Recovery**

## Template (paste this into the "Content" field)

```html
<h2>Reset your SchoolPay Lite password</h2>

<p>We received a request to reset your SchoolPay Lite password.</p>

<h3>Option 1 — Verification code</h3>
<p>Enter this code on SchoolPay Lite:</p>
<p style="font-size: 24px; font-weight: bold; letter-spacing: 4px;">{{ .Token }}</p>

<h3>Option 2 — Reset link</h3>
<p>
  <a href="{{ .ConfirmationURL }}">Reset your password</a>
</p>

<p>If you didn't request this, you can safely ignore this email.</p>
```

## Subject line (paste into the "Subject" field)

```
Reset your SchoolPay Lite password
```

## Why both variables are needed

- `{{ .Token }}` — Supabase replaces this with the 8-digit recovery OTP.
  The frontend `verifyOtp({ type: "recovery" })` call verifies this code.
- `{{ .ConfirmationURL }}` — Supabase generates a signed recovery URL using
  the `redirectTo` value passed to `resetPasswordForEmail()`, which is
  `https://schoolpaylite.com.ng/reset-password`. Never hard-code a URL here —
  always use `{{ .ConfirmationURL }}` so Supabase constructs the correct link.

## Redirect URL allowlist

**Supabase Dashboard → Authentication → URL Configuration → Redirect URLs**

Ensure this entry is present:

```
https://schoolpaylite.com.ng/reset-password
```

Without it, Supabase will reject the `redirectTo` value and the reset link
will fail.

## Frontend code reference

- `src/routes/forgot-password.tsx` — method selector (Email link / OTP code),
  `resetPasswordForEmail({ redirectTo: canonicalUrl("/reset-password") })`,
  8-digit OTP entry and verification via `verifyOtp({ type: "recovery" })`.
- `src/routes/reset-password.tsx` — handles both the email-link flow (URL
  hash) and the OTP flow (active session).
- `src/lib/url.ts` — `canonicalUrl()` ensures `https://` protocol for the
  production domain `schoolpaylite.com.ng`.
```
