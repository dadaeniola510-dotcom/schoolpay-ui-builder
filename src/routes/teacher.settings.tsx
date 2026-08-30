import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

import { Mono, Notice, PageHeader, Panel } from "@/components/teacher/Shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { teacher } from "@/lib/teacher-mock";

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
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");

  function submit() {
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
            <dd className="mt-1 text-sm text-ink-navy">{teacher.name}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-[0.12em] text-slate-muted">Staff ID</dt>
            <dd className="mt-1">
              <Mono className="text-sm text-ink-navy">{teacher.staffId}</Mono>
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-[0.12em] text-slate-muted">School</dt>
            <dd className="mt-1 text-sm text-ink-navy">{teacher.school}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-[0.12em] text-slate-muted">Term</dt>
            <dd className="mt-1">
              <Mono className="text-sm text-ink-navy">{teacher.term}</Mono>
            </dd>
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

      <div className="mt-6">
        <Notice>
          This preview keeps everything in the browser, so nothing you change here is saved yet.
        </Notice>
      </div>
    </>
  );
}
