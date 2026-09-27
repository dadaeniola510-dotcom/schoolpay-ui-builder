import { createFileRoute } from "@tanstack/react-router";
import { ShieldAlert } from "lucide-react";

import { PageHeader } from "@/components/student/StudentShell";
import { useAuth } from "@/lib/auth-context";
import { useStudent } from "@/components/student/context";
import { DeleteAccountDialog } from "@/components/dashboard/DeleteAccountDialog";

export const Route = createFileRoute("/student/settings")({
  head: () => ({
    meta: [
      { title: "Account Settings — SchoolPay Lite" },
      { name: "description", content: "Manage your student account." },
    ],
  }),
  component: StudentSettings,
});

function StudentSettings() {
  const { session } = useAuth();
  const { pupil, className, schoolName } = useStudent();

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <PageHeader title="Account Settings" subtitle="Your profile and account security." />

      <section className="space-y-4 rounded-2xl border border-slate/15 bg-white p-5 card-elevate">
        <h3 className="font-display text-lg text-navy">Profile</h3>
        <dl className="space-y-3 text-sm">
          <div className="flex items-center justify-between border-b border-slate/10 pb-2.5">
            <dt className="text-slate-muted">Name</dt>
            <dd className="font-medium text-navy">{session?.name ?? ([pupil?.first_name, pupil?.last_name].filter(Boolean).join(" ") || "—")}</dd>
          </div>
          <div className="flex items-center justify-between border-b border-slate/10 pb-2.5">
            <dt className="text-slate-muted">Email</dt>
            <dd className="font-medium text-navy">{session?.email ?? "—"}</dd>
          </div>
          {pupil?.admission_no ? (
            <div className="flex items-center justify-between border-b border-slate/10 pb-2.5">
              <dt className="text-slate-muted">Student ID</dt>
              <dd className="font-mono text-navy">{pupil.admission_no}</dd>
            </div>
          ) : null}
          {className ? (
            <div className="flex items-center justify-between border-b border-slate/10 pb-2.5">
              <dt className="text-slate-muted">Class</dt>
              <dd className="font-medium text-navy">{className}</dd>
            </div>
          ) : null}
          {schoolName ? (
            <div className="flex items-center justify-between">
              <dt className="text-slate-muted">School</dt>
              <dd className="font-medium text-navy">{schoolName}</dd>
            </div>
          ) : null}
        </dl>
      </section>

      <section className="space-y-4 rounded-2xl border border-destructive/30 bg-white p-5 card-elevate">
        <h3 className="flex items-center gap-2 font-display text-lg text-navy">
          <ShieldAlert className="h-5 w-5 shrink-0 text-destructive" /> Danger zone
        </h3>
        <p className="text-sm text-slate">
          Deleting your account permanently removes your student login and personal data.
          Your school records (results, attendance, report cards) stay with the school.
          This action cannot be undone.
        </p>
        <DeleteAccountDialog triggerLabel="Delete my account" accountLabel="your student" />
      </section>
    </div>
  );
}
