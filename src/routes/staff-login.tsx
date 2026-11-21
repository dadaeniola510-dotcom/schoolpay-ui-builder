import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { roleDashboard } from "@/lib/app-state";
import { useAuth } from "@/lib/auth-context";

export const Route = createFileRoute("/staff-login")({
  head: () => ({
    meta: [
      { title: "Platform Admin Sign In — SchoolPay Lite" },
      {
        name: "description",
        content: "Internal sign-in for SchoolPay Lite platform staff.",
      },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Platform Admin Sign In — SchoolPay Lite" },
      { property: "og:description", content: "Internal sign-in for SchoolPay Lite platform staff." },
    ],
  }),
  component: StaffLogin,
});

function StaffLogin() {
  const navigate = useNavigate();
  const { signInStaff } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const res = await signInStaff(email, password);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    navigate({ to: roleDashboard(res.role) });
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-secondary px-5 py-16">
      <div className="animate-load-in w-full max-w-sm rounded-xl border border-border bg-card p-8">
        <p className="text-xs font-medium uppercase tracking-wide text-slate">
          SchoolPay Lite — Staff
        </p>
        <h1 className="mt-4 text-lg font-semibold text-ink-navy">Platform Admin Sign In</h1>
        <p className="mt-1 text-xs text-slate-500">For the SchoolPay Lite team only. Teachers, principals, finance staff, parents and pupils sign in on the <a href="/login" className="underline">main sign-in page</a>.</p>

        <form className="mt-6 space-y-4" onSubmit={submit}>
          <div className="space-y-2">
            <Label htmlFor="staff-email" className="text-xs text-slate">
              Email
            </Label>
            <Input
              id="staff-email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@schoolpay.ng"
              disabled={busy}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="staff-password" className="text-xs text-slate">
              Password
            </Label>
            <Input
              id="staff-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={busy}
            />
          </div>
          {error ? <p className="text-xs text-destructive">{error}</p> : null}
          <Button type="submit" className="w-full bg-ink-navy text-primary-foreground hover:bg-ink-navy/90" disabled={busy}>
            {busy ? "Signing in…" : "Sign In"}
          </Button>
        </form>
      </div>
    </div>
  );
}
