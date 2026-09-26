import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";

import { VerifiedBadge } from "@/components/brand/VerifiedBadgeHome";
import { PublicShell } from "@/components/layout/PublicShell";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-context";

export const Route = createFileRoute("/parent-signup")({
  head: () => ({
    meta: [
      { title: "Create a parent account — SchoolPay Lite" },
      {
        name: "description",
        content: "Sign up as a parent to pay fees and track your children's records.",
      },
    ],
  }),
  component: ParentSignUpPage,
});

function ParentSignUpPage() {
  const navigate = useNavigate();
  const { signUpParent } = useAuth();
  const search = useSearch({ strict: false }) as { name?: string; email?: string };
  const [name, setName] = useState(search.name ?? "");
  const [email, setEmail] = useState(search.email ?? "");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setError("Enter your full name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      return setError("Enter a valid email address.");
    if (password.length < 8) return setError("Use at least 8 characters.");
    if (password !== confirm) return setError("Passwords do not match.");

    setBusy(true);
    const res = await signUpParent(name.trim(), email.trim(), password);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    if (res.needsVerification) {
      navigate({ to: "/verify-email", search: { email: email.trim(), name: name.trim() } });
    } else {
      navigate({ to: "/parent" });
    }
  }

  return (
    <PublicShell>
      <section className="mx-auto flex w-full max-w-md flex-col px-5 py-20 sm:px-8">
        <VerifiedBadge size={44} title="" />
        <h1 className="mt-6 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          Create a parent account
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Sign up to pay school fees and follow your children's attendance, homework and report
          cards. You can link a child with a code from their class teacher after signing up.
        </p>

        <form
          className="mt-8 rounded-2xl border border-border bg-card p-6 shadow-soft"
          onSubmit={submit}
        >
          <label className="block text-sm font-medium text-foreground" htmlFor="ps-name">
            Full name
          </label>
          <input
            id="ps-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Mr. Emeka Nwosu"
            className="mt-2 w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
          />

          <label className="mt-5 block text-sm font-medium text-foreground" htmlFor="ps-email">
            Email address
          </label>
          <input
            id="ps-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@email.com"
            className="mt-2 w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
          />

          <label className="mt-5 block text-sm font-medium text-foreground" htmlFor="ps-password">
            Password
          </label>
          <input
            id="ps-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 8 characters"
            className="mt-2 w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
          />

          <label className="mt-5 block text-sm font-medium text-foreground" htmlFor="ps-confirm">
            Confirm password
          </label>
          <input
            id="ps-confirm"
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="Re-enter password"
            className="mt-2 w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
          />

          {error ? <p className="mt-3 text-xs text-destructive">{error}</p> : null}
          <Button type="submit" disabled={busy} className="mt-7 w-full">
            {busy ? "Creating account…" : "Create account"}
          </Button>
        </form>

        <p className="mt-8 text-sm text-muted-foreground">
          Already have an account?{" "}
          <a href="/login" className="font-medium text-foreground underline">
            Sign in
          </a>
        </p>
      </section>
    </PublicShell>
  );
}
