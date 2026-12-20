import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

import { VerifiedBadge } from "@/components/brand/VerifiedBadgeHome";
import { PublicShell } from "@/components/layout/PublicShell";
import { isStudentId } from "@/lib/student-utils";
import { requestStudentResetServer } from "@/lib/student.server";

export const Route = createFileRoute("/student-reset")({
  head: () => ({ meta: [{ title: "Lost your password? — SchoolPay Lite" }] }),
  component: StudentResetPage,
});

function StudentResetPage() {
  const [id, setId] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!isStudentId(id)) return setError("Enter your Student ID, for example SPL/26/0123.");
    setBusy(true);
    try {
      await requestStudentResetServer({ data: { studentId: id } });
      setSent(true);
    } catch {
      setError("Could not send your request. Check your connection and try again.");
    }
    setBusy(false);
  }

  return (
    <PublicShell>
      <section className="mx-auto flex w-full max-w-md flex-col px-5 py-20 sm:px-8">
        <VerifiedBadge size={44} title="" />
        <h1 className="mt-6 font-display text-3xl font-semibold tracking-tight text-foreground">Lost your password?</h1>
        {sent ? (
          <div className="mt-8 rounded-2xl border border-border bg-card p-6 shadow-soft">
            <p className="font-medium text-foreground">Request sent to your teacher</p>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Tell your class teacher you lost your password. When they approve it, we will send a link to the email you gave your
              school. Open it and choose a new password.
            </p>
            <Link to="/login" className="mt-5 inline-block text-sm font-medium underline">Back to sign in</Link>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-8 rounded-2xl border border-border bg-card p-6 shadow-soft">
            <p className="text-sm leading-relaxed text-muted-foreground">
              Enter your Student ID. Your teacher will be asked to approve a new password link.
            </p>
            <label htmlFor="sr-id" className="mt-5 block text-sm font-medium text-foreground">Student ID</label>
            <input
              id="sr-id"
              value={id}
              onChange={(e) => setId(e.target.value)}
              placeholder="SPL/26/0123"
              autoCapitalize="characters"
              className="mt-2 w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm outline-none"
            />
            {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
            <button
              type="submit"
              disabled={busy}
              className="mt-5 w-full rounded-xl bg-foreground px-4 py-2.5 text-sm font-medium text-background disabled:opacity-50"
            >
              {busy ? "Sending…" : "Ask my teacher"}
            </button>
          </form>
        )}
      </section>
    </PublicShell>
  );
}
