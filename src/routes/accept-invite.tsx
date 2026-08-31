import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";

import { VerifiedBadge } from "@/components/brand/VerifiedBadgeHome";
import { PublicShell } from "@/components/layout/PublicShell";
import { Button } from "@/components/ui/button";
import { roleDashboard, useApp, type Role } from "@/lib/app-state";
import { useAuth } from "@/lib/auth-context";

export const Route = createFileRoute("/accept-invite")({
  head: () => ({
    meta: [
      { title: "Accept your invite — SchoolPay Lite" },
      {
        name: "description",
        content: "Set your password and join your school on SchoolPay Lite.",
      },
    ],
  }),
  component: AcceptInvitePage,
});

/** Maps the in-memory invite role to our internal Role type. */
function inviteRoleToRole(r: string): Role {
  if (r === "finance_staff") return "finance_staff";
  return r as Role;
}

function AcceptInvitePage() {
  const navigate = useNavigate();
  const { findInvite, inviteLinkFor } = useApp();
  const { signUpWithInvite } = useAuth();
  const search = useSearch({ strict: false }) as { code?: string };

  const [code, setCode] = useState(search.code ?? "");
  const [submitted, setSubmitted] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const lookup = code.trim().toUpperCase();
  const invite = submitted || lookup ? findInvite(lookup) ?? null : null;

  function handleLookup() {
    setError(null);
    if (!lookup) {
      setError("Enter your invite code.");
      return;
    }
    const inv = findInvite(lookup);
    if (!inv) {
      setError("Invalid invite code. Check the code and try again.");
      setSubmitted(true);
      return;
    }
    if (inv.status === "used") {
      setError("This invite code has already been used.");
      setSubmitted(true);
      return;
    }
    if (inv.status === "revoked") {
      setError("This invite code has been revoked.");
      setSubmitted(true);
      return;
    }
    setSubmitted(true);
  }

  async function handleAccept(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setError("Enter your full name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      return setError("Enter a valid email address.");
    if (password.length < 8) return setError("Use at least 8 characters.");
    if (password !== confirm) return setError("Passwords do not match.");

    if (!invite) return setError("Invite not found.");

    setBusy(true);
    const role = inviteRoleToRole(invite.role);
    const res = await signUpWithInvite(
      name.trim(),
      email.trim(),
      password,
      role,
      invite.schoolId,
    );
    setBusy(false);
    if (!res.ok) return setError(res.error);
    navigate({ to: roleDashboard(res.role) });
  }

  return (
    <PublicShell>
      <section className="mx-auto flex w-full max-w-md flex-col px-5 py-20 sm:px-8">
        <VerifiedBadge size={44} title="" />
        <h1 className="mt-6 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          Accept your invite
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Enter the invite code your school gave you to create your account.
        </p>

        {!submitted && !invite ? (
          <form
            className="mt-8 rounded-2xl border border-border bg-card p-6 shadow-soft"
            onSubmit={(e) => {
              e.preventDefault();
              handleLookup();
            }}
          >
            <label className="block text-sm font-medium text-foreground" htmlFor="invite-code">
              Invite code
            </label>
            <input
              id="invite-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g. TCH-4H9K-22XQ"
              className="mt-2 w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
            />
            {error ? <p className="mt-2 text-xs text-destructive">{error}</p> : null}
            <Button type="submit" className="mt-6 w-full">
              Look up invite
            </Button>
            <p className="mt-4 text-center text-xs text-muted-foreground">
              Have a link with the code? It fills in automatically.
            </p>
          </form>
        ) : invite ? (
          <form
            className="mt-8 rounded-2xl border border-border bg-card p-6 shadow-soft"
            onSubmit={handleAccept}
          >
            <div className="rounded-xl border border-border bg-secondary/40 px-4 py-3 text-sm">
              <p className="font-medium text-foreground">
                {invite.schoolName || "Your school"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                You're joining as{" "}
                <span className="font-medium text-foreground">
                  {invite.role === "principal"
                    ? "Principal"
                    : invite.role === "teacher"
                      ? "Teacher"
                      : "Finance Staff"}
                </span>
                {invite.inviteeName ? ` — invited for ${invite.inviteeName}` : ""}.
              </p>
            </div>

            <label className="mt-5 block text-sm font-medium text-foreground" htmlFor="ai-name">
              Full name
            </label>
            <input
              id="ai-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              defaultValue={invite.inviteeName ?? ""}
              placeholder="Your full name"
              className="mt-2 w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
            />

            <label className="mt-5 block text-sm font-medium text-foreground" htmlFor="ai-email">
              Email address
            </label>
            <input
              id="ai-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              defaultValue={invite.inviteeEmail ?? ""}
              placeholder="you@school.edu.ng"
              className="mt-2 w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
            />

            <label className="mt-5 block text-sm font-medium text-foreground" htmlFor="ai-password">
              Password
            </label>
            <input
              id="ai-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              className="mt-2 w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
            />

            <label className="mt-5 block text-sm font-medium text-foreground" htmlFor="ai-confirm">
              Confirm password
            </label>
            <input
              id="ai-confirm"
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Re-enter password"
              className="mt-2 w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
            />

            {error ? <p className="mt-3 text-xs text-destructive">{error}</p> : null}
            <Button type="submit" className="mt-7 w-full" disabled={busy}>
              {busy ? "Creating account…" : "Create account & continue"}
            </Button>
          </form>
        ) : (
          <div className="mt-8 rounded-2xl border border-border bg-card p-6 shadow-soft">
            <p className="text-sm text-destructive">{error ?? "Invite not found."}</p>
            <Button
              variant="outline"
              className="mt-4"
              onClick={() => {
                setSubmitted(false);
                setError(null);
              }}
            >
              Try a different code
            </Button>
          </div>
        )}
      </section>
    </PublicShell>
  );
}
