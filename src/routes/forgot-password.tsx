import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

import { VerifiedBadge } from "@/components/brand/VerifiedBadgeHome";
import { PublicShell } from "@/components/layout/PublicShell";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { getSupabase } from "@/lib/supabase";
import { canonicalUrl } from "@/lib/url";

type Method = "link" | "otp";
type Step = "form" | "link-sent" | "otp-entry";

/** Seconds before allowing a resend. Matches Supabase Auth's default rate limit. */
const RESEND_COOLDOWN_SEC = 60;
/** Supabase Auth recovery OTP is 8 digits. */
const OTP_LENGTH = 8;

export const Route = createFileRoute("/forgot-password")({
  head: () => ({
    meta: [
      { title: "Reset your password — SchoolPay Lite" },
      {
        name: "description",
        content:
          "Request a password reset link or verification code for your SchoolPay Lite account.",
      },
    ],
  }),
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [method, setMethod] = useState<Method>("link");
  const [step, setStep] = useState<Step>("form");
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Resend countdown ticker
  useEffect(() => {
    if (countdown <= 0) return;
    timerRef.current = setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [countdown > 0]);

  function startCountdown() {
    setCountdown(RESEND_COOLDOWN_SEC);
  }

  /**
   * Requests a recovery email via Supabase Auth. Both the link and OTP flows
   * use this same call — the Recovery email template carries both
   * `{{ .ConfirmationURL }}` (link) and `{{ .Token }}` (OTP code).
   * Returns true on success (or swallowed non-transport error), false on
   * network/transport failure.
   */
  async function requestRecovery(): Promise<boolean> {
    const sb = getSupabase();
    if (!sb) {
      setError("Authentication is not configured. Please contact support.");
      return false;
    }
    const { error: apiError } = await sb.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: canonicalUrl("/reset-password"),
    });
    if (apiError) {
      const msg = (apiError.message ?? "").toLowerCase();
      if (msg.includes("fetch") || msg.includes("network") || msg.includes("failed to send")) {
        setError("Couldn't reach the server. Check your connection and try again.");
        return false;
      }
      // Any other error — including an unknown email — is treated as success
      // so we never reveal which addresses exist in the system.
    }
    return true;
  }

  async function handleContinue(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      return setError("Enter a valid email address.");

    setBusy(true);
    const ok = await requestRecovery();
    setBusy(false);
    if (!ok) return;

    if (method === "link") {
      setStep("link-sent");
    } else {
      setStep("otp-entry");
      setOtp("");
      startCountdown();
    }
  }

  async function verifyOtpCode(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (otp.length !== OTP_LENGTH)
      return setError(`Enter the ${OTP_LENGTH}-digit verification code.`);

    setBusy(true);
    const sb = getSupabase();
    if (!sb) {
      setBusy(false);
      return setError("Authentication is not configured. Please contact support.");
    }

    const { error: otpError } = await sb.auth.verifyOtp({
      email: email.trim(),
      token: otp,
      type: "recovery",
    });
    setBusy(false);

    if (otpError) {
      const msg = (otpError.message ?? "").toLowerCase();
      if (msg.includes("rate limit") || msg.includes("too many"))
        return setError("Too many attempts. Please wait a moment and try again.");
      if (msg.includes("expired") || msg.includes("invalid") || msg.includes("token"))
        return setError("This verification code is invalid or has expired. Request a new one.");
      if (msg.includes("fetch") || msg.includes("network"))
        return setError("Couldn't reach the server. Check your connection and try again.");
      return setError("Verification failed. Please try again or request a new code.");
    }

    // OTP verified — flag the OTP recovery flow so /reset-password knows to
    // expect a session instead of a URL hash, then navigate there.
    try {
      sessionStorage.setItem("spl-otp-recovery", "1");
    } catch {
      /* sessionStorage unavailable — getSession() fallback still works */
    }
    navigate({ to: "/reset-password" });
  }

  async function resendCode() {
    setError(null);
    setBusy(true);
    await requestRecovery();
    setBusy(false);
    startCountdown();
  }

  function changeEmail() {
    setStep("form");
    setOtp("");
    setError(null);
    setCountdown(0);
  }

  return (
    <PublicShell>
      <section className="mx-auto flex w-full max-w-md flex-col px-5 py-20 sm:px-8">
        <VerifiedBadge size={44} title="" />
        <h1 className="mt-6 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          Reset your password
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Enter your email address and choose how you'd like to reset your password.
        </p>

        {/* ── Method selection + email ── */}
        {step === "form" ? (
          <form
            className="mt-8 rounded-2xl border border-border bg-card p-6 shadow-soft"
            onSubmit={handleContinue}
          >
            <label className="block text-sm font-medium text-foreground" htmlFor="fp-email">
              Email address
            </label>
            <input
              id="fp-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@email.com"
              className="mt-2 w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
            />

            <fieldset className="mt-6">
              <legend className="block text-sm font-medium text-foreground">
                How would you like to reset it?
              </legend>
              <div className="mt-3 space-y-3">
                <label
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
                    method === "link"
                      ? "border-primary bg-primary/5"
                      : "border-input hover:border-foreground/30"
                  }`}
                >
                  <input
                    type="radio"
                    name="reset-method"
                    value="link"
                    checked={method === "link"}
                    onChange={() => setMethod("link")}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                  />
                  <span className="flex-1">
                    <span className="block text-sm font-medium text-foreground">Email link</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      Get a secure link in your email.
                    </span>
                  </span>
                </label>

                <label
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
                    method === "otp"
                      ? "border-primary bg-primary/5"
                      : "border-input hover:border-foreground/30"
                  }`}
                >
                  <input
                    type="radio"
                    name="reset-method"
                    value="otp"
                    checked={method === "otp"}
                    onChange={() => setMethod("otp")}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                  />
                  <span className="flex-1">
                    <span className="block text-sm font-medium text-foreground">OTP code</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      Get a one-time verification code in your email.
                    </span>
                  </span>
                </label>
              </div>
            </fieldset>

            {error ? (
              <p className="mt-3 text-xs text-destructive" role="alert">
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={busy}
              className="mt-7 w-full rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground shadow-soft transition-transform hover:-translate-y-0.5 disabled:opacity-60"
            >
              {busy ? "Sending…" : "Continue"}
            </button>
          </form>
        ) : null}

        {/* ── Link sent confirmation ── */}
        {step === "link-sent" ? (
          <div className="mt-8 rounded-2xl border border-border bg-card p-6 shadow-soft">
            <p className="text-sm leading-relaxed text-foreground">
              If an account exists for that email, you'll receive a password reset link.
            </p>
            <p className="mt-3 text-xs text-muted-foreground">
              The link expires after a short time. Check your spam folder if you don't see it.
            </p>
            <Link
              to="/login"
              className="mt-6 inline-block text-sm font-medium text-foreground underline"
            >
              Back to sign in
            </Link>
          </div>
        ) : null}

        {/* ── OTP entry ── */}
        {step === "otp-entry" ? (
          <div className="mt-8 rounded-2xl border border-border bg-card p-6 shadow-soft">
            <h2 className="font-display text-xl font-semibold tracking-tight text-foreground">
              Enter your verification code
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              We sent a verification code to your email.
            </p>

            <div className="mt-4 flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Email</span>
              <span className="text-xs font-medium text-foreground">{email.trim()}</span>
            </div>

            <form className="mt-5" onSubmit={verifyOtpCode}>
              <label className="block text-sm font-medium text-foreground" htmlFor="fp-otp">
                Verification code
              </label>
              <InputOTP
                id="fp-otp"
                maxLength={OTP_LENGTH}
                value={otp}
                onChange={(val) => setOtp(val)}
                disabled={busy}
                autoFocus
                autoComplete="one-time-code"
                inputMode="numeric"
                pattern="^[0-9]+$"
                containerClassName="gap-1.5 sm:gap-2"
                className="mt-3"
              >
                <InputOTPGroup>
                  {Array.from({ length: OTP_LENGTH }).map((_, i) => (
                    <InputOTPSlot
                      key={i}
                      index={i}
                      className="h-11 w-7 text-sm sm:h-12 sm:w-10 sm:text-base"
                    />
                  ))}
                </InputOTPGroup>
              </InputOTP>

              {error ? (
                <p className="mt-3 text-xs text-destructive" role="alert">
                  {error}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={busy || otp.length !== OTP_LENGTH}
                className="mt-6 w-full rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground shadow-soft transition-transform hover:-translate-y-0.5 disabled:opacity-60"
              >
                {busy ? "Verifying…" : "Verify code"}
              </button>
            </form>

            <div className="mt-5 border-t border-border pt-4">
              <p className="text-xs text-muted-foreground">Didn't receive it?</p>
              <button
                type="button"
                onClick={resendCode}
                disabled={busy || countdown > 0}
                className="mt-1.5 text-sm font-medium text-foreground underline disabled:opacity-50 disabled:no-underline"
              >
                {countdown > 0 ? `Resend code (${countdown}s)` : "Resend code"}
              </button>
            </div>

            <button
              type="button"
              onClick={changeEmail}
              className="mt-3 text-sm font-medium text-muted-foreground underline hover:text-foreground"
            >
              Change email
            </button>
          </div>
        ) : null}

        <p className="mt-8 text-sm text-muted-foreground">
          Remembered your password?{" "}
          <Link to="/login" className="font-medium text-foreground underline">
            Sign in
          </Link>
        </p>
      </section>
    </PublicShell>
  );
}
