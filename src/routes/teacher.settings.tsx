import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

import { Mono, Notice, PageHeader, Panel } from "@/components/teacher/Shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth-context";
import { changeMyPasswordServer } from "@/lib/account.server";
import { DeleteAccountDialog } from "@/components/dashboard/DeleteAccountDialog";

export const Route = createFileRoute("/teacher/settings")({
  head: () => ({
    meta: [
      { title: "Account Settings — SchoolPay Lite" },
      { name: "description", content: "Review your staff details and change your password." },
      { property: "og:title", content: "Account Settings — SchoolPay Lite" },
      {
        property: "og:description",
        content: "Review your staff details and change your password.",
      },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const { session } = useAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");

  async function submit() {
    if (!current || !next || !confirm) {
      toast.error("Fill in all three password fields.");
      return;
    }
    if (next.length < 8) {
      toast.error("Use at least 8 characters for your new password.");
      return;
    }
    if (next !== confirm) {
      toast.error("The new passwords do not match.");
      return;
    }
    const r = await changeMyPasswordServer({ data: { current, next } });
    if (!r.ok) {
      toast.error(r.error);
      return;
    }
    setCurrent("");
    setNext("");
    setConfirm("");
    toast.success("Password updated");
  }

  return (
    <>
      <PageHeader title="Account settings" description="Your staff record and sign-in security." />

      <Panel title="Staff details" hint="Contact the school office to correct these.">
        <dl className="grid gap-5 sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase tracking-[0.12em] text-slate-muted">Name</dt>
            <dd className="mt-1 text-sm text-ink-navy">{session?.name ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-[0.12em] text-slate-muted">Email</dt>
            <dd className="mt-1 text-sm text-ink-navy">{session?.email ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-[0.12em] text-slate-muted">User ID</dt>
            <dd className="mt-1">
              <Mono className="text-sm text-ink-navy">{session?.userId ?? "—"}</Mono>
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-[0.12em] text-slate-muted">Role</dt>
            <dd className="mt-1 text-sm text-ink-navy capitalize">{session?.role ?? "—"}</dd>
          </div>
        </dl>
      </Panel>

      <Panel title="Change password" className="mt-6">
        <div className="grid max-w-md gap-4">
          <div>
            <Label htmlFor="pw-current" className="text-xs text-slate-muted">
              Current password
            </Label>
            <Input
              id="pw-current"
              type="password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              className="mt-2 bg-parchment/60"
            />
          </div>
          <div>
            <Label htmlFor="pw-new" className="text-xs text-slate-muted">
              New password
            </Label>
            <Input
              id="pw-new"
              type="password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
              className="mt-2 bg-parchment/60"
            />
          </div>
          <div>
            <Label htmlFor="pw-confirm" className="text-xs text-slate-muted">
              Confirm new password
            </Label>
            <Input
              id="pw-confirm"
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="mt-2 bg-parchment/60"
            />
          </div>
          <div className="flex items-center gap-4">
            <Button onClick={submit} className="bg-ink-navy hover:bg-ink-navy-soft">
              Update password
            </Button>
            <span className="text-xs text-slate-muted">Minimum 8 characters.</span>
          </div>
        </div>
      </Panel>
      <Panel title="Danger zone" className="mt-6 border-destructive/30">
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-ink-navy">Delete account</p>
            <p className="mt-1 max-w-md text-xs text-slate-muted">
              Permanently removes your teacher login and personal data. Class records, pupil data,
              and scores stay with the school. This action cannot be undone.
            </p>
          </div>
          <DeleteAccountDialog triggerLabel="Delete my account" accountLabel="your teacher" />
        </div>
      </Panel>
    </>
  );
}
