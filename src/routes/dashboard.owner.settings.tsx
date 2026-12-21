import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Eye, EyeOff, KeyRound, ShieldAlert } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, Pill } from "@/components/dashboard/primitives";
import { VerifiedBadge } from "@/components/brand/VerifiedBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth-context";
import { changeMyPasswordServer } from "@/lib/account.server";
import { useSchool } from "@/lib/supabase-data";
import { DeleteAccountDialog } from "@/components/dashboard/DeleteAccountDialog";
import { LeadershipControls } from "@/components/owner/LeadershipControls";
import { AiPlanCard } from "@/components/owner/AiPlanCard";
import { SectionsCard } from "@/components/owner/SectionsCard";
import { SchoolStructureLeadership } from "@/components/owner/SchoolStructureLeadership";

export const Route = createFileRoute("/dashboard/owner/settings")({
  head: () => ({
    meta: [
      { title: "Account Settings — SchoolPay Lite" },
      { name: "description", content: "Manage your owner account password, profile and security." },
    ],
  }),
  component: OwnerSettings,
});

function OwnerSettings() {
  const { session } = useAuth();
  const { data: school } = useSchool(session?.schoolId ?? null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);

  const passwordsMatch = next.length > 0 && next === confirm;

  async function submitPassword() {
    if (!current || !next || !confirm) { toast.error("Fill in all password fields"); return; }
    if (!passwordsMatch) { toast.error("New password and confirmation do not match"); return; }
    if (next.length < 8) { toast.error("The new password must be at least 8 characters"); return; }
    const r = await changeMyPasswordServer({ data: { current, next } });
    if (!r.ok) { toast.error(r.error); return; }
    toast.success("Password updated");
    setCurrent(""); setNext(""); setConfirm("");
  }

  return (
    <div>
      <PageHeader title="Account Settings" description="Manage your login, profile and account security." />

      <LeadershipControls />
      <SectionsCard />
      <div className="mt-6"><AiPlanCard /></div>

      <div className="mt-6" />
      <SchoolStructureLeadership />

      <div className="mt-6 grid gap-5 lg:grid-cols-[1.2fr_1fr]">
        <SectionCard title="Change password" description="Use a strong password you don't use elsewhere.">
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Current password</Label>
              <div className="relative">
                <Input type={show ? "text" : "password"} value={current} onChange={(e) => setCurrent(e.target.value)} className="pr-10" />
                <button type="button" onClick={() => setShow((s) => !s)} className="absolute inset-y-0 right-2.5 flex items-center text-muted-foreground hover:text-foreground" aria-label={show ? "Hide" : "Show"}>
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>New password</Label>
              <Input type="password" value={next} onChange={(e) => setNext(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Confirm new password</Label>
              <Input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </div>
            {confirm.length > 0 && (
              <p className={passwordsMatch ? "text-xs text-emerald" : "text-xs text-destructive"}>
                {passwordsMatch ? "Passwords match" : "Passwords do not match"}
              </p>
            )}
            <Button onClick={submitPassword}><KeyRound className="mr-1.5 size-4" /> Update password</Button>
          </div>
        </SectionCard>

        <SectionCard title="Profile">
          <div className="flex items-center gap-3">
            <VerifiedBadge size={40} tone="gold" />
            <div>
              <div className="font-display text-[17px] font-semibold">{session?.name ?? "—"}</div>
              <div className="text-sm text-muted-foreground">{school?.name ?? "—"}</div>
            </div>
          </div>
          <div className="mt-4 space-y-3 border-t border-hairline pt-4">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Role</span>
              <Pill tone="navy">Owner</Pill>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Email</span>
              <span className="font-medium">{session?.email ?? "—"}</span>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Danger zone" description="Account deletion is permanent and cannot be undone." className="lg:col-span-2 border-destructive/30">
          <div className="flex flex-col items-start justify-between gap-4 rounded-lg border border-destructive/30 bg-destructive/5 p-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <div className="rounded-full bg-destructive/10 p-2.5"><ShieldAlert className="size-4 text-destructive" /></div>
              <div>
                <div className="text-sm font-medium">Delete account</div>
                <p className="mt-1 max-w-md text-xs text-muted-foreground">
                  Permanently removes your owner login and personal data. The school and all its records are preserved.
                  If you are the only Owner, deletion will be blocked — assign another Owner first.
                </p>
              </div>
            </div>
            <DeleteAccountDialog triggerLabel="Delete my account" accountLabel="your owner" />
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
