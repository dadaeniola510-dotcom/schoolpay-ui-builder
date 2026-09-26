import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { VerifiedBadge } from "@/components/brand/VerifiedBadgeHome";
import { PublicShell } from "@/components/layout/PublicShell";
import { roleDashboard } from "@/lib/app-state";
import { useAuth } from "@/lib/auth-context";
import { getSupabase } from "@/lib/supabase";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Sign in — SchoolPay Lite" },
      {
        name: "description",
        content:
          "Sign in to SchoolPay Lite. For owners, principals, finance staff, teachers, pupils and parents of approved Nigerian private schools.",
      },
      { property: "og:title", content: "Sign in — SchoolPay Lite" },
      {
        property: "og:description",
        content: "Sign in to your approved school on SchoolPay Lite.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const { signIn, resendVerification } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [resendBusy, setResendBusy] = useState(false);
  const [resendMsg, setResendMsg] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNeedsVerification(false);
    setResendMsg(null);
    if (!identifier.trim()) return setError("Enter your email or Student ID.");
    if (!password) return setError("Enter your password.");
    setBusy(true);
    const res = await signIn(identifier, password);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      if (res.needsVerification) setNeedsVerification(true);
      return;
    }
    navigate({ to: roleDashboard(res.role) });
  }

  async function handleResend() {
    setResendBusy(true);
    setResendMsg(null);
    const res = await resendVerification(identifier.trim());
    setResendBusy(false);
    setResendMsg(res.ok ? "Verification code sent. Check your email." : res.error);
  }

  return (
    <PublicShell>
      <section className="mx-auto flex w-full max-w-md flex-col px-5 py-20 sm:px-8">
        <VerifiedBadge size={44} title="" />
        <h1 className="mt-6 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          Welcome back
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Sign in to your school. Owners, principals, finance staff, teachers, pupils and parents.
        </p>

        <form
          className="mt-8 rounded-2xl border border-border bg-card p-6 shadow-soft"
          onSubmit={submit}
        >
          <label className="block text-sm font-medium text-foreground" htmlFor="login-id">
            Email or Student ID
          </label>
          <input
            id="login-id"
            type="text"
            autoComplete="username"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="you@school.edu.ng or SPL/26/1234"
            className="mt-2 w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
          />
          <p className="mt-1.5 text-xs text-muted-foreground">
            Pupils sign in with their Student ID.
          </p>

          <label
            className="mt-5 block text-sm font-medium text-foreground"
            htmlFor="login-password"
          >
            Password
          </label>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="mt-2 w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
          />

          <div className="mt-2 flex justify-end">
            <Link
              to="/forgot-password"
              className="text-xs font-medium text-muted-foreground underline hover:text-foreground"
            >
              Forgot password?
            </Link>
          </div>

          {error ? <p className="mt-3 text-xs text-destructive">{error}</p> : null}

          {needsVerification ? (
            <div className="mt-4 rounded-xl border border-border bg-secondary/40 p-4">
              {resendMsg ? (
                <p className="mb-2 text-xs text-foreground">{resendMsg}</p>
              ) : null}
              <button
                type="button"
                onClick={handleResend}
                disabled={resendBusy}
                className="text-sm font-medium text-foreground underline disabled:opacity-50"
              >
                {resendBusy ? "Sending…" : "Resend verification code"}
              </button>
            </div>
          ) : null}

          <button
            type="submit"
            disabled={busy}
            className="mt-7 w-full rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground shadow-soft transition-transform hover:-translate-y-0.5 disabled:opacity-60"
          >
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <p className="mt-8 text-sm text-muted-foreground">
          New parent?{" "}
          <Link to="/parent-signup" className="font-medium text-foreground underline">
            Create an account
          </Link>
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          Your school not on SchoolPay Lite yet?{" "}
          <Link to="/register-school" className="font-medium text-foreground underline">
            Register your school
          </Link>
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          Platform staff?{" "}
          <Link to="/staff-login" className="font-medium text-foreground underline">
            Staff sign in
          </Link>
        </p>
      </section>
    </PublicShell>
  );
}
