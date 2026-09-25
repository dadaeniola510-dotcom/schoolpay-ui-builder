import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

import { VerifiedBadge } from "@/components/brand/VerifiedBadgeHome";
import { PublicShell } from "@/components/layout/PublicShell";
import { getSupabase } from "@/lib/supabase";
import { canonicalUrl } from "@/lib/url";

export const Route = createFileRoute("/forgot-password")({
  head: () => ({
    meta: [
      { title: "Reset your password — SchoolPay Lite" },
      {
        name: "description",
        content: "Request a password reset link for your SchoolPay Lite account.",
      },
    ],
  }),
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      return setError("Enter a valid email address.");

    setBusy(true);
    const sb = getSupabase();
    if (!sb) {
      setBusy(false);
      return setError("Authentication is not configured. Please contact support.");
    }

    const { error: apiError } = await sb.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: canonicalUrl("/reset-password"),
    });
    setBusy(false);

    if (apiError) {
      // Surface only genuine transport failures. Anything else — including an
      // unknown email — is treated as success so we never reveal which
      // addresses exist in the system.
      const msg = (apiError.message ?? "").toLowerCase();
      if (msg.includes("fetch") || msg.includes("network") || msg.includes("failed to send")) {
        return setError("Couldn't reach the server. Check your connection and try again.");
      }
    }

    setSent(true);
  }

  return (
    <PublicShell>
      <section className="mx-auto flex w-full max-w-md flex-col px-5 py-20 sm:px-8">
        <VerifiedBadge size={44} title="" />
        <h1 className="mt-6 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          Reset your password
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Enter your email address and we'll send you a link to set a new password.
        </p>

        {sent ? (
          <div className="mt-8 rounded-2xl border border-border bg-card p-6 shadow-soft">
            <p className="text-sm leading-relaxed text-foreground">
              If an account exists for that email, you'll receive a password reset email.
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
        ) : (
          <form
            className="mt-8 rounded-2xl border border-border bg-card p-6 shadow-soft"
            onSubmit={submit}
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

            {error ? <p className="mt-3 text-xs text-destructive">{error}</p> : null}

            <button
              type="submit"
              disabled={busy}
              className="mt-7 w-full rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground shadow-soft transition-transform hover:-translate-y-0.5 disabled:opacity-60"
            >
              {busy ? "Sending link…" : "Send reset link"}
            </button>
          </form>
        )}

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
