import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { Eye, EyeOff, ShieldAlert, KeyRound } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, Pill } from "@/components/dashboard/primitives";
import { VerifiedBadge } from "@/components/brand/VerifiedBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { SCHOOL } from "@/lib/mock/principal";

export const Route = createFileRoute("/principal/settings")({
  head: () => ({
    meta: [
      { title: "Account Settings — SchoolPay Lite" },
      { name: "description", content: "Manage your principal account password, profile and danger zone." },
      { property: "og:title", content: "Account Settings — SchoolPay Lite" },
      { property: "og:description", content: "Manage your principal account password, profile and danger zone." },
    ],
  }),
  component: SettingsPage,
});

function PasswordField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <div className="relative">
        <Input
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="pr-10"
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          className="absolute inset-y-0 right-2.5 flex items-center text-muted-foreground hover:text-foreground"
          aria-label={show ? "Hide password" : "Show password"}
        >
          {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
    </div>
  );
}

function SettingsPage() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [confirmSchoolName, setConfirmSchoolName] = useState("");

  const passwordsMatch = next.length > 0 && next === confirm;
  const showMismatch = confirm.length > 0 && !passwordsMatch;
  const canDelete = confirmSchoolName.trim() === SCHOOL.name;

  function submitPassword() {
    if (!current || !next || !confirm) {
      toast.error("Fill in all password fields");
      return;
    }
    if (!passwordsMatch) {
      toast.error("New password and confirmation do not match");
      return;
    }
    toast.success("Password updated");
    setCurrent("");
    setNext("");
    setConfirm("");
  }

  function confirmDelete() {
    toast.error("Account deletion is disabled in this demo");
    setConfirmSchoolName("");
  }

  return (
    <div>
      <PageHeader title="Account Settings" description="Manage your login, profile details and account security." />

      <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
        <SectionCard title="Change password" description="Use a strong password you don't use elsewhere.">
          <div className="space-y-4">
            <PasswordField label="Current password" value={current} onChange={setCurrent} />
            <PasswordField label="New password" value={next} onChange={setNext} />
            <PasswordField label="Confirm new password" value={confirm} onChange={setConfirm} />
            {confirm.length > 0 && (
              <p className={showMismatch ? "text-xs text-destructive" : "text-xs text-emerald"}>
                {showMismatch ? "Passwords do not match" : "Passwords match"}
              </p>
            )}
            <Button onClick={submitPassword}>
              <KeyRound className="mr-1.5 size-4" /> Update password
            </Button>
          </div>
        </SectionCard>

        <SectionCard title="Profile">
          <div className="flex items-center gap-3">
            <VerifiedBadge size={40} tone="gold" />
            <div>
              <div className="font-display text-[17px] font-semibold">{SCHOOL.principal}</div>
              <div className="text-sm text-muted-foreground">{SCHOOL.name}</div>
            </div>
          </div>
          <div className="mt-4 space-y-3 border-t border-hairline pt-4">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Role</span>
              <Pill tone="navy">Principal</Pill>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Staff ID</span>
              <span className="numeric font-medium">PRIN-0001</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Term</span>
              <span className="font-medium">{SCHOOL.term}</span>
            </div>
          </div>
        </SectionCard>

        <SectionCard
          title="Danger zone"
          description="Deleting your account removes access to this dashboard permanently. This action cannot be undone."
          className="lg:col-span-2 border-destructive/30"
        >
          <div className="flex flex-col items-start justify-between gap-4 rounded-lg border border-destructive/30 bg-destructive/5 p-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <div className="rounded-full bg-destructive/10 p-2.5">
                <ShieldAlert className="size-4 text-destructive" />
              </div>
              <div>
                <div className="text-sm font-medium">Delete account</div>
                <p className="mt-1 max-w-md text-xs text-muted-foreground">
                  This will permanently remove your principal account and access to {SCHOOL.name}'s dashboard.
                </p>
              </div>
            </div>
            <AlertDialog onOpenChange={(open) => !open && setConfirmSchoolName("")}>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" className="shrink-0">Delete account</Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete your account?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Type the school name exactly, <span className="font-medium text-foreground">{SCHOOL.name}</span>,
                    to confirm you understand this action is permanent.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <div className="space-y-1.5 py-1">
                  <Label htmlFor="confirmSchool">School name</Label>
                  <Input
                    id="confirmSchool"
                    value={confirmSchoolName}
                    onChange={(e) => setConfirmSchoolName(e.target.value)}
                    placeholder={SCHOOL.name}
                  />
                </div>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    disabled={!canDelete}
                    onClick={confirmDelete}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                    Permanently delete account
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
