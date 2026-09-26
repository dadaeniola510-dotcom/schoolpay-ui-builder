import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

import { VerifiedBadge } from "@/components/brand/VerifiedBadgeHome";
import { PublicShell } from "@/components/layout/PublicShell";
import { Button } from "@/components/ui/button";
import { roleDashboard, type Role } from "@/lib/app-state";
import { useAuth } from "@/lib/auth-context";
import { validateInviteCodeServer } from "@/lib/staff-invitation.server";

export const Route = createFileRoute("/accept-invite")({
  validateSearch: (search: Record<string, unknown>) => ({
    ...search,
    invite: typeof search["invite"] === "string" ? search["invite"] : undefined,
    school: typeof search["school"] === "string" ? search["school"] : undefined,
  }),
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

type Invitation = {
  email: string;
  fullName: string;
  role: Role;
  schoolName: string;
};

function roleLabel(r: Role): string {
  if (r === "principal") return "Principal";
  if (r === "teacher") return "Teacher";
  if (r === "finance_staff") return "Finance Staff";
  return r;
}

function AcceptInvitePage() {
  const navigate = useNavigate();
  const { signUpWithInvite, loading: authLoading } = useAuth();
  const search = useSearch({ strict: false }) as { invite?: string; school?: string };

  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [lookingUp, setLookingUp] = useState(true);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [code, setCode] = useState(search.invite ?? "");

  // Sign-up form state
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Auto-lookup the invite code on mount if it's in the URL.
  useEffect(() => {
    if (authLoading) return;
    const initialCode = (search.invite ?? "").trim();
    if (initialCode) {
      lookupInvite(initialCode);
    } else {
      setLookingUp(false);
    }
  }, [authLoading, search.invite]);

  async function lookupInvite(rawCode: string) {
    setLookingUp(true);
    setLookupError(null);
    const result = await validateInviteCodeServer({
      data: { inviteCode: rawCode.trim().toUpperCase() },
    });
    if (!result.ok) {
      setLookupError(result.error);
      setInvitation(null);
      setLookingUp(false);
      return;
    }
    setInvitation({
      email: result.email,
      fullName: result.fullName,
      role: result.role,
      schoolName: result.schoolName,
    });
    setName(result.fullName);
    setLookingUp(false);
  }

  function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    const c = code.trim();
    if (!c) {
      setLookupError("Enter your invite code.");
      return;
    }
    lookupInvite(c);
  }

  async function handleAccept(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!invitation) return setError("Invalid invitation. Ask for a fresh invite link.");
    if (!name.trim()) return setError("Enter your full name.");
    if (password.length < 8) return setError("Use at least 8 characters.");
    if (password !== confirm) return setError("Passwords do not match.");

    setBusy(true);
    const res = await signUpWithInvite(
      name.trim(),
      invitation.email,
      password,
      code.trim().toUpperCase(),
    );
    setBusy(false);

    if (!res.ok) return setError(res.error);

    if (res.needsVerification) {
      navigate({
        to: "/verify-staff",
        search: { email: invitation.email, code: code.trim().toUpperCase(), name: name.trim() },
      });
    } else {
      navigate({ to: roleDashboard((res.role ?? "teacher") as Role) });
    }
  }

  // Loading state
  if (lookingUp || authLoading) {
    return (
      <PublicShell>
        <section className="mx-auto flex w-full max-w-md flex-col items-center px-5 py-20 sm:px-8">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
          <p className="mt-3 text-sm text-muted-foreground">Checking your invite…</p>
        </section>
      </PublicShell>
    );
  }

  // Code entry (no code in URL, or lookup failed and needs manual entry)
  if (!invitation) {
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

          <form
            className="mt-8 rounded-2xl border border-border bg-card p-6 shadow-soft"
            onSubmit={handleLookup}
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
            {lookupError ? <p className="mt-2 text-xs text-destructive">{lookupError}</p> : null}
            <Button type="submit" className="mt-6 w-full">
              Look up invite
            </Button>
            <p className="mt-4 text-center text-xs text-muted-foreground">
              Have a link with the code? It fills in automatically.
            </p>
          </form>
        </section>
      </PublicShell>
    );
  }

  // Invitation found — show sign-up form
  return (
    <PublicShell>
      <section className="mx-auto flex w-full max-w-md flex-col px-5 py-20 sm:px-8">
        <VerifiedBadge size={44} title="" />
        <h1 className="mt-6 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          Accept your invite
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Set a password to activate your {roleLabel(invitation.role)} account.
        </p>

        <form
          className="mt-8 rounded-2xl border border-border bg-card p-6 shadow-soft"
          onSubmit={handleAccept}
        >
          <div className="rounded-xl border border-border bg-secondary/40 px-4 py-3 text-sm">
            <p className="font-medium text-foreground">{invitation.schoolName}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              You're joining as{" "}
              <span className="font-medium text-foreground">{roleLabel(invitation.role)}</span>.
            </p>
          </div>

          <label className="mt-5 block text-sm font-medium text-foreground" htmlFor="ai-name">
            Full name
          </label>
          <input
            id="ai-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your full name"
            className="mt-2 w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
          />

          <label className="mt-5 block text-sm font-medium text-foreground" htmlFor="ai-email">
            Email address
          </label>
          <input
            id="ai-email"
            type="email"
            value={invitation.email}
            readOnly
            className="mt-2 w-full rounded-xl border border-input bg-secondary/40 px-3.5 py-2.5 text-sm text-muted-foreground outline-none"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            This email was set by your school and cannot be changed.
          </p>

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
          <p className="mt-3 text-center text-xs text-muted-foreground">
            You'll receive an 8-digit verification code by email.
          </p>
        </form>
      </section>
    </PublicShell>
  );
}
