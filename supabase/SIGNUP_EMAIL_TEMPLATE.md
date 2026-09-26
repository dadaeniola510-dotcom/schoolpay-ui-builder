# Supabase Auth — Signup Email Verification Template

## Manual action required in the Supabase Dashboard

This template configures the email Supabase Auth sends when a parent signs up
on SchoolPay Lite and email confirmation is enabled.

---

## 1. Enable Email Confirmation

In the Supabase Dashboard:

1. Go to **Authentication → Sign In / Providers → Email**.
2. Turn **ON** the **"Confirm email"** toggle.

This affects ONLY `supabase.auth.signUp()` calls (used by parent signup).
Staff accounts created via the Admin API (`createUser` with `email_confirm: true`)
and principal invites (`inviteUserByEmail`) remain auto-confirmed regardless
of this setting.

---

## 2. Update the "Confirm signup" Email Template

In the Supabase Dashboard:

1. Go to **Authentication → Email Templates**.
2. Select the **"Confirm signup"** template.
3. Set the **Subject** to:

```
Verify your SchoolPay Lite email
```

4. Set the **Body** to:

```html
<h2>Verify your email</h2>

<p>
Welcome to SchoolPay Lite.
</p>

<p>
Use the verification code below to confirm that you own this email address:
</p>

<h1>{{ .Token }}</h1>

<p>
Enter this code in SchoolPay Lite to complete your registration.
</p>

<p>
If you did not create this account, you can ignore this email.
</p>

<p>
— SchoolPay Lite
</p>
```

### Important notes

- `{{ .Token }}` is the official Supabase variable for the OTP code. It renders
  as an 8-digit numeric code (e.g. `12345678`).
- Do **NOT** use `{{ .ConfirmationURL }}` in this template — parent signup uses
  OTP verification, not a confirmation link.
- This template is separate from the **"Recovery"** template used by the
  password-reset flow. Do not modify the Recovery template.

---

## 3. Redirect URLs (no change needed)

Parent signup uses OTP verification handled entirely inside the application.
No new redirect URL is required.

The existing password-reset redirect URL must remain intact:

```
https://schoolpaylite.com.ng/reset-password
```

---

## Summary of what changed

| What | Before | After |
|------|--------|-------|
| Parent signup | Auto-confirmed via service-role key (no email) | `supabase.auth.signUp()` sends OTP email |
| Verification | None | `verifyOtp({ type: "email" })` — 8-digit code |
| Resend | N/A | `resend({ type: "signup" })` |
| Login (unverified) | Error message only | "Please verify your email" + resend button |
| Password reset | `verifyOtp({ type: "recovery" })` | **Unchanged** |
| Staff invitations | Auto-confirmed via admin API | **Unchanged** |
