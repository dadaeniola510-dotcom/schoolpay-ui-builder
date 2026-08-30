import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

import { VerifiedBadge } from "@/components/brand/VerifiedBadgeHome";
import { PublicShell } from "@/components/layout/PublicShell";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Sign in — SchoolPay Lite" },
      {
        name: "description",
        content:
          "Sign in to SchoolPay Lite. For owners, principals, finance staff, teachers and parents of approved Nigerian private schools.",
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
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  return (
    <PublicShell>
      <section className="mx-auto flex w-full max-w-md flex-col px-5 py-20 sm:px-8">
        <VerifiedBadge size={44} title="" />
        <h1 className="mt-6 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          Welcome back
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Sign in to your approved school. For owners, principals, finance staff, teachers and
          parents.
        </p>

        <form
          className="mt-8 rounded-2xl border border-border bg-card p-6 shadow-soft"
          onSubmit={(e) => e.preventDefault()}
        >
          <label className="block text-sm font-medium text-foreground" htmlFor="login-email">
            Email address
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@school.edu.ng"
            className="mt-2 w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
          />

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

          <button
            type="submit"
            className="mt-7 w-full rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground shadow-soft transition-transform hover:-translate-y-0.5"
          >
            Sign in
          </button>

          <p className="mt-4 text-center text-xs text-muted-foreground">
            Sign-in is not active yet — accounts open once your school is verified.
          </p>
        </form>

        <p className="mt-8 text-sm text-muted-foreground">
          Your school not on SchoolPay Lite yet?{" "}
          <Link to="/register-school" className="font-medium text-foreground underline">
            Register your school
          </Link>
        </p>
      </section>
    </PublicShell>
  );
}
