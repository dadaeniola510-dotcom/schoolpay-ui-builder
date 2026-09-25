import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { VerifiedBadge } from "@/components/brand/VerifiedBadgeHome";
import { PublicShell } from "@/components/layout/PublicShell";
import { useAuth } from "@/lib/auth-context";
import { getSupabase } from "@/lib/supabase";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Set a new password — SchoolPay Lite" },
      {
        name: "description",
        content: "Set a new password for your SchoolPay Lite account.",
      },
    ],
  }),
  component: ResetPasswordPage,
});

type LinkState = "checking" | "ready" | "invalid";
type Phase = "form" | "success";

/**
 * Parse the recovery token / error from the initial URL hash. The hash is
 * captured synchronously on first render (before supabase-js clears it while
 * detecting the session) so the result is deterministic regardless of when
 * the PASSWORD_RECOVERY event fires.
 */
function parseRecoveryHash(href: string): { error: string | null; recovery: boolean } {
  const idx = href.indexOf("#");
  if (idx < 0) return { error: null, recovery: false };
  const params = new URLSearchParams(href.slice(idx + 1));
  const type = params.get("type");
  const token = params.get("access_token");
  return {
    error: params.get("error"),
    recovery: type === "recovery" && Boolean(token),
  };
}

function ResetPasswordPage() {
  const { signOut } = useAuth();
  // Capture the full URL once, before any effect clears the hash.
  const initialHref = useState(() =>
    typeof window !== "undefined" ? window.location.href : "",
  )[0];
  const [linkState, setLinkState] = useState<LinkState>("checking");
  const [phase, setPhase] = useState<Phase>("form");

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) {
      setLinkState("invalid");
      return;
    }

    const parsed = parseRecoveryHash(initialHref);
    // The OTP flow establishes a recovery session via verifyOtp() instead of
    // a URL hash. /forgot-password sets a sessionStorage flag before navigating
    // here so we know to look for a session rather than a hash.
    const otpFlow =
      typeof sessionStorage !== "undefined" &&
      sessionStorage.getItem("spl-otp-recovery") === "1";

    // Explicit error in the link → invalid.
    if (parsed.error) {
      setLinkState("invalid");
      return;
    }
    // No recovery hash and not an OTP flow → invalid (direct visit without a
    // recovery session).
    if (!parsed.recovery && !otpFlow) {
      setLinkState("invalid");
      return;
    }
    // One-time use — clear the flag so a refresh lands on "invalid".
    if (otpFlow && typeof sessionStorage !== "undefined") {
      sessionStorage.removeItem("spl-otp-recovery");
    }

    let done = false;
    const settle = (s: LinkState) => {
      if (!done) {
        done = true;
        setLinkState(s);
      }
    };

    const { data: sub } = sb.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" && session) settle("ready");
    });

    // The event may have fired before we subscribed; confirm via getSession.
    // If the token is expired/invalid no event fires and we time out below.
    sb.auth.getSession().then(({ data }) => {
      if (data.session) settle("ready");
    });

    const t = setTimeout(() => settle("invalid"), 5000);
    return () => {
      sub.subscription.unsubscribe();
      clearTimeout(t);
    };
  }, [initialHref]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError("Use at least 8 characters.");
    if (password !== confirm) return setError("Passwords do not match.");

    setBusy(true);
    const sb = getSupabase();
    if (!sb) {
      setBusy(false);
      return setError("Authentication is not configured. Please contact support.");
    }

    const { data, error: apiError } = await sb.auth.updateUser({ password });
    setBusy(false);

    if (apiError) {
      const msg = (apiError.message ?? "").toLowerCase();
      if (msg.includes("fetch") || msg.includes("network"))
        return setError("Couldn't reach the server. Check your connection and try again.");
      return setError(apiError.message);
    }
    if (!data?.user) {
      return setError("Your reset link is invalid or has expired. Please request a new one.");
    }

    // Password updated — sign out the recovery session so the user signs in
    // fresh with their new password.
    await signOut();
    setPhase("success");
  }

  return (
    <PublicShell>
      <section className="mx-auto flex w-full max-w-md flex-col px-5 py-20 sm:px-8">
        <VerifiedBadge size={44} title="" />
        <h1 className="mt-6 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          Set a new password
        </h1>

        {linkState === "checking" ? (
          <p className="mt-8 text-sm leading-relaxed text-muted-foreground">
            Verifying your reset link…
          </p>
        ) : null}

        {linkState === "invalid" ? (
          <div className="mt-8 rounded-2xl border border-border bg-card p-6 shadow-soft">
            <p className="text-sm leading-relaxed text-foreground">
              This password reset link is invalid or has expired.
            </p>
            <p className="mt-3 text-xs text-muted-foreground">
              Reset links can only be used once and expire after a short time. Request a new one to
              continue.
            </p>
            <Link
              to="/forgot-password"
              className="mt-6 inline-block text-sm font-medium text-foreground underline"
            >
              Request a new link
            </Link>
          </div>
        ) : null}

        {linkState === "ready" && phase === "form" ? (
          <form
            className="mt-8 rounded-2xl border border-border bg-card p-6 shadow-soft"
            onSubmit={submit}
          >
            <label className="block text-sm font-medium text-foreground" htmlFor="rp-password">
              New password
            </label>
            <input
              id="rp-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              className="mt-2 w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
            />

            <label
              className="mt-5 block text-sm font-medium text-foreground"
              htmlFor="rp-confirm"
            >
              Confirm new password
            </label>
            <input
              id="rp-confirm"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Re-enter password"
              className="mt-2 w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
            />

            {error ? <p className="mt-3 text-xs text-destructive">{error}</p> : null}

            <button
              type="submit"
              disabled={busy}
              className="mt-7 w-full rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground shadow-soft transition-transform hover:-translate-y-0.5 disabled:opacity-60"
            >
              {busy ? "Updating password…" : "Update password"}
            </button>
          </form>
        ) : null}

        {linkState === "ready" && phase === "success" ? (
          <div className="mt-8 rounded-2xl border border-border bg-card p-6 shadow-soft">
            <p className="text-sm leading-relaxed text-foreground">
              Your password has been updated successfully.
            </p>
            <p className="mt-3 text-xs text-muted-foreground">
              Sign in with your new password to continue.
            </p>
            <Link
              to="/login"
              className="mt-6 inline-block text-sm font-medium text-foreground underline"
            >
              Sign in
            </Link>
          </div>
        ) : null}
      </section>
    </PublicShell>
  );
}
