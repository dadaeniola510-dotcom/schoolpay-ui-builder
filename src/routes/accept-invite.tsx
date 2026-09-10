import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

import { VerifiedBadge } from "@/components/brand/VerifiedBadgeHome";
import { PublicShell } from "@/components/layout/PublicShell";
import { Button } from "@/components/ui/button";
import { roleDashboard, type Role } from "@/lib/app-state";
import { useAuth } from "@/lib/auth-context";
import { getSupabase } from "@/lib/supabase";
import { roleFromInviteCode, useSchool } from "@/lib/supabase-data";

export const Route = createFileRoute("/accept-invite")({
  // Parse invite + school params. Preserve all other params (e.g. Supabase's
  // PKCE "code" param that gets appended to the redirect URL).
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

type InviteSession = {
  name: string;
  role: Role;
  schoolId: string;
};

function roleLabel(r: Role): string {
  if (r === "principal") return "Principal";
  if (r === "teacher") return "Teacher";
  if (r === "finance_staff") return "Finance Staff";
  return r;
}

function AcceptInvitePage() {
  const navigate = useNavigate();
  const { signUpWithInvite, completeInviteWithSession, loading: authLoading } = useAuth();
  const search = useSearch({ strict: false }) as { invite?: string; school?: string };

  const [inviteSession, setInviteSession] = useState<InviteSession | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);

  // Manual-link flow state
  const [code, setCode] = useState(search.invite ?? "");
  const [submitted, setSubmitted] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Check for an existing session — this happens when the principal clicks
  // the invite email link and Supabase verifies the invite + establishes a
  // session (detectSessionInUrl: true on the Supabase client).
  useEffect(() => {
    if (authLoading) return;
    const sb = getSupabase();
    if (!sb) {
      setCheckingSession(false);
      return;
    }
    sb.auth.getUser().then(({ data }) => {
      const meta = data.user?.user_metadata;
      if (data.user && meta?.["invited_via"] === "principal_invite" && meta?.["school_id"]) {
        setInviteSession({
          name: (meta["full_name"] as string) ?? "",
          role: "principal",
          schoolId: meta["school_id"] as string,
        });
      }
      setCheckingSession(false);
    });
  }, [authLoading]);

  const lookup = code.trim().toUpperCase();
  const role = roleFromInviteCode(lookup);
  const schoolId = search.school ?? inviteSession?.schoolId ?? null;
  const { data: school } = useSchool(schoolId);
  const schoolName = school?.name ?? "Your school";

  function handleLookup() {
    setError(null);
    if (!lookup) {
      setError("Enter your invite code.");
      return;
    }
    const r = roleFromInviteCode(lookup);
    if (!r) {
      setError("Invalid invite code. Teacher codes start with TCH, finance with FIN, principal with PRN.");
      setSubmitted(false);
      return;
    }
    if (!schoolId) {
      setError("This invite link is missing a school. Ask your school for a fresh invite link.");
      setSubmitted(false);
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
    if (!role || !schoolId) return setError("Invalid invite. Ask for a fresh invite link.");

    setBusy(true);
    const res = await signUpWithInvite(
      name.trim(),
      email.trim(),
      password,
      role,
      schoolId,
    );
    setBusy(false);
    if (!res.ok) return setError(res.error);
    navigate({ to: roleDashboard(res.role) });
  }

  async function handleSetPassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError("Use at least 8 characters.");
    if (password !== confirm) return setError("Passwords do not match.");

    setBusy(true);
    const res = await completeInviteWithSession(password);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    navigate({ to: roleDashboard(res.role) });
  }

  if (checkingSession || authLoading) {
    return (
      <PublicShell>
        <section className="mx-auto flex w-full max-w-md flex-col items-center px-5 py-20 sm:px-8">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
          <p className="mt-3 text-sm text-muted-foreground">Checking your invite…</p>
        </section>
      </PublicShell>
    );
  }

  // Email-invite flow: user arrived with a session from clicking the email link
  if (inviteSession) {
    return (
      <PublicShell>
        <section className="mx-auto flex w-full max-w-md flex-col px-5 py-20 sm:px-8">
          <VerifiedBadge size={44} title="" />
          <h1 className="mt-6 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Set your password
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Welcome, {inviteSession.name}. Set a password to activate your Principal account.
          </p>
          <form
            className="mt-8 rounded-2xl border border-border bg-card p-6 shadow-soft"
            onSubmit={handleSetPassword}
          >
            <div className="rounded-xl border border-border bg-secondary/40 px-4 py-3 text-sm">
              <p className="font-medium text-foreground">{inviteSession.name}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                You're joining as{" "}
                <span className="font-medium text-foreground">{roleLabel(inviteSession.role)}</span>.
              </p>
            </div>

            <label className="mt-5 block text-sm font-medium text-foreground" htmlFor="sp-password">
              Password
            </label>
            <input
              id="sp-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              className="mt-2 w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
            />

            <label className="mt-5 block text-sm font-medium text-foreground" htmlFor="sp-confirm">
              Confirm password
            </label>
            <input
              id="sp-confirm"
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Re-enter password"
              className="mt-2 w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
            />

            {error ? <p className="mt-3 text-xs text-destructive">{error}</p> : null}
            <Button type="submit" className="mt-7 w-full" disabled={busy}>
              {busy ? "Activating account…" : "Set password & continue"}
            </Button>
          </form>
        </section>
      </PublicShell>
    );
  }

  // Manual-link flow: no session — use invite code to sign up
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

        {!submitted || !role || !schoolId ? (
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
        ) : (
          <form
            className="mt-8 rounded-2xl border border-border bg-card p-6 shadow-soft"
            onSubmit={handleAccept}
          >
            <div className="rounded-xl border border-border bg-secondary/40 px-4 py-3 text-sm">
              <p className="font-medium text-foreground">{schoolName}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                You're joining as{" "}
                <span className="font-medium text-foreground">{roleLabel(role)}</span>.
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
              value={email}
              onChange={(e) => setEmail(e.target.value)}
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
        )}
      </section>
    </PublicShell>
  );
}
