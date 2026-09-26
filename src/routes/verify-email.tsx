import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

import { VerifiedBadge } from "@/components/brand/VerifiedBadgeHome";
import { PublicShell } from "@/components/layout/PublicShell";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { useAuth } from "@/lib/auth-context";
import { getSupabase } from "@/lib/supabase";
import { completeParentSignupServer } from "@/lib/student.server";

export const Route = createFileRoute("/verify-email")({
  validateSearch: (search: Record<string, unknown>) => ({
    ...search,
    email: typeof search["email"] === "string" ? search["email"] : undefined,
    name: typeof search["name"] === "string" ? search["name"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Verify your email — SchoolPay Lite" },
      {
        name: "description",
        content: "Verify your email address to complete your SchoolPay Lite account.",
      },
    ],
  }),
  component: VerifyEmailPage,
});

/** Seconds before allowing a resend. Matches Supabase Auth's default rate limit. */
const RESEND_COOLDOWN_SEC = 60;
/** Supabase Auth email OTP is 8 digits. */
const OTP_LENGTH = 8;

type Phase = "entry" | "verifying" | "success";

function VerifyEmailPage() {
  const navigate = useNavigate();
  const { refreshSession } = useAuth();
  const search = useSearch({ strict: false }) as { email?: string; name?: string };

  const email = search.email ?? "";
  const name = search.name ?? "";

  const [otp, setOtp] = useState("");
  const [phase, setPhase] = useState<Phase>("entry");
  const [error, setError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(0);
  const [resendBusy, setResendBusy] = useState(false);
  const [resendMsg, setResendMsg] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // If no email in search params, the user didn't come from signup — redirect.
  useEffect(() => {
    if (!email) navigate({ to: "/parent-signup" });
  }, [email, navigate]);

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

  // Start the countdown on mount (the signup email was just sent).
  useEffect(() => {
    if (email) startCountdown();
  }, []);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (otp.length !== OTP_LENGTH)
      return setError(`Enter the ${OTP_LENGTH}-digit verification code.`);

    setPhase("verifying");
    const sb = getSupabase();
    if (!sb) {
      setPhase("entry");
      return setError("Authentication is not configured. Please contact support.");
    }

    const { data, error: otpError } = await sb.auth.verifyOtp({
      email: email.trim(),
      token: otp,
      type: "email",
    });

    if (otpError) {
      setPhase("entry");
      const msg = (otpError.message ?? "").toLowerCase();
      if (msg.includes("rate limit") || msg.includes("too many"))
        return setError("Too many attempts. Please wait a moment and try again.");
      if (msg.includes("expired") || msg.includes("invalid") || msg.includes("token"))
        return setError("This verification code is invalid or has expired. Request a new one.");
      if (msg.includes("fetch") || msg.includes("network"))
        return setError("Couldn't reach the server. Check your connection and try again.");
      return setError("Verification failed. Please try again or request a new code.");
    }

    // OTP verified — sync the session token to the cookie so the server
    // function can authenticate us, then write the parent profile + role.
    const accessToken = data.session?.access_token;
    if (accessToken && typeof document !== "undefined") {
      document.cookie = `spl-auth-token=${accessToken}; path=/; SameSite=Lax; max-age=3600`;
    }

    const result = await completeParentSignupServer({
      data: { name: name || email.trim() },
    });

    if (!result.ok) {
      setPhase("entry");
      return setError(result.error);
    }

    // Re-resolve the session so the profile/role are reflected, then go to the dashboard.
    await refreshSession();
    setPhase("success");
    // Brief success state before navigating.
    setTimeout(() => navigate({ to: "/parent" }), 1500);
  }

  async function handleResend() {
    setError(null);
    setResendMsg(null);
    setResendBusy(true);
    const sb = getSupabase();
    if (!sb) {
      setResendBusy(false);
      return setResendMsg("Authentication is not configured.");
    }

    const { error: resendError } = await sb.auth.resend({
      type: "signup",
      email: email.trim(),
    });
    setResendBusy(false);

    if (resendError) {
      const msg = (resendError.message ?? "").toLowerCase();
      if (msg.includes("rate limit") || msg.includes("too many"))
        return setResendMsg("Too many requests. Please wait a moment and try again.");
      if (msg.includes("fetch") || msg.includes("network"))
        return setResendMsg("Couldn't reach the server. Check your connection and try again.");
      return setResendMsg("Could not resend the code. Please try again later.");
    }

    setResendMsg("A new verification code has been sent to your email.");
    startCountdown();
  }

  function changeEmail() {
    navigate({ to: "/parent-signup", search: { name, email } });
  }

  if (!email) return null;

  return (
    <PublicShell>
      <section className="mx-auto flex w-full max-w-md flex-col px-5 py-20 sm:px-8">
        <VerifiedBadge size={44} title="" />

        {phase === "success" ? (
          <>
            <h1 className="mt-6 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              Email verified
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              Your email has been verified. Taking you to your dashboard…
            </p>
          </>
        ) : (
          <>
            <h1 className="mt-6 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              Verify your email
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              We sent an {OTP_LENGTH}-digit verification code to:
            </p>
            <p className="mt-1 text-sm font-medium text-foreground">{email.trim()}</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Enter the code below to verify your email.
            </p>

            <form
              className="mt-8 rounded-2xl border border-border bg-card p-6 shadow-soft"
              onSubmit={handleVerify}
            >
              <label className="block text-sm font-medium text-foreground" htmlFor="ve-otp">
                Verification code
              </label>
              <InputOTP
                id="ve-otp"
                maxLength={OTP_LENGTH}
                value={otp}
                onChange={(val) => setOtp(val)}
                disabled={phase === "verifying"}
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
                disabled={phase === "verifying" || otp.length !== OTP_LENGTH}
                className="mt-6 w-full rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground shadow-soft transition-transform hover:-translate-y-0.5 disabled:opacity-60"
              >
                {phase === "verifying" ? "Verifying…" : "Verify email"}
              </button>
            </form>

            <div className="mt-5 border-t border-border pt-4">
              <p className="text-xs text-muted-foreground">Didn't receive it?</p>
              {resendMsg ? (
                <p className="mt-1.5 text-xs text-foreground">{resendMsg}</p>
              ) : null}
              <button
                type="button"
                onClick={handleResend}
                disabled={resendBusy || countdown > 0}
                className="mt-1.5 text-sm font-medium text-foreground underline disabled:opacity-50 disabled:no-underline"
              >
                {resendBusy
                  ? "Sending…"
                  : countdown > 0
                    ? `Resend code (${countdown}s)`
                    : "Resend code"}
              </button>
            </div>

            <button
              type="button"
              onClick={changeEmail}
              className="mt-3 text-sm font-medium text-muted-foreground underline hover:text-foreground"
            >
              Change email
            </button>
          </>
        )}

        <p className="mt-8 text-sm text-muted-foreground">
          Already verified?{" "}
          <Link to="/login" className="font-medium text-foreground underline">
            Sign in
          </Link>
        </p>
      </section>
    </PublicShell>
  );
}
