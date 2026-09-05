/**
 * Real sign-in modal for the school homepage — wired to Supabase auth via
 * the app's AuthProvider (same code path as /login). On success the user is
 * routed to the dashboard for their role.
 */
import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/lib/auth-context";
import { roleDashboard } from "@/lib/app-state";

export function AuthDialog({
  open,
  onOpenChange,
  schoolName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  schoolName: string;
}) {
  const navigate = useNavigate();
  const { signIn } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!identifier.trim()) return setError("Enter your email or Student ID.");
    if (!password) return setError("Enter your password.");
    setBusy(true);
    const res = await signIn(identifier, password);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    onOpenChange(false);
    navigate({ to: roleDashboard(res.role) });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Sign in to {schoolName}</DialogTitle>
          <DialogDescription>
            For parents, students, teachers and school staff. You'll land on
            your dashboard after signing in.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="mt-2 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="school-signin-id" className="text-sm font-medium text-foreground">
              Email or Student ID
            </label>
            <input
              id="school-signin-id"
              type="text"
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="you@example.com or SPL/26/1234"
              className="w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm outline-none placeholder:text-muted-foreground/70"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="school-signin-password" className="text-sm font-medium text-foreground">
              Password
            </label>
            <input
              id="school-signin-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm outline-none placeholder:text-muted-foreground/70"
            />
          </div>

          {error ? <p className="text-xs text-destructive">{error}</p> : null}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-soft transition-transform hover:-translate-y-0.5 disabled:opacity-60"
            style={{ background: "var(--school-primary)" }}
          >
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <p className="mt-4 text-sm text-muted-foreground">
          New parent?{" "}
          <Link to="/parent-signup" className="font-medium text-foreground underline underline-offset-2">
            Create an account
          </Link>
        </p>
      </DialogContent>
    </Dialog>
  );
}
