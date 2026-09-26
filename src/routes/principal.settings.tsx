import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { Eye, EyeOff, ShieldAlert, KeyRound, Building2, Loader2, CheckCircle2 } from "lucide-react";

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
import { useAuth } from "@/lib/auth-context";
import { useSchool } from "@/lib/supabase-data";
import { createPaystackSubaccount } from "@/lib/paystack.server";
import { LogoutButton } from "@/components/dashboard/LogoutButton";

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

function PasswordField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [show, setShow] = useState(false);
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <div className="relative">
        <Input type={show ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} className="pr-10" />
        <button type="button" onClick={() => setShow((s) => !s)} className="absolute inset-y-0 right-2.5 flex items-center text-muted-foreground hover:text-foreground" aria-label={show ? "Hide password" : "Show password"}>
          {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
    </div>
  );
}

function SettingsPage() {
  const { session } = useAuth();
  const { data: school, reload: reloadSchool } = useSchool(session?.schoolId ?? null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [confirmSchoolName, setConfirmSchoolName] = useState("");

  // Settlement account state
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [savingBank, setSavingBank] = useState(false);

  const subaccountReady = !!school?.paystack_subaccount_code;

  async function saveSettlementAccount() {
    if (!session?.schoolId || !bankName.trim() || !accountNumber.trim()) {
      toast.error("Enter your bank name and account number.");
      return;
    }
    if (accountNumber.replace(/\D/g, "").length !== 10) {
      toast.error("Account number must be 10 digits.");
      return;
    }
    setSavingBank(true);
    const res = await createPaystackSubaccount({
      data: {
        schoolId: session.schoolId,
        bankName: bankName.trim(),
        accountNumber: accountNumber.replace(/\D/g, ""),
        businessName: school?.name ?? "School",
      },
    });
    setSavingBank(false);
    if (res.ok) {
      toast.success("Settlement account linked — payments will route to your bank.");
      setBankName("");
      setAccountNumber("");
      reloadSchool();
    } else {
      toast.error(res.error);
    }
  }

  const passwordsMatch = next.length > 0 && next === confirm;
  const showMismatch = confirm.length > 0 && !passwordsMatch;
  const canDelete = confirmSchoolName.trim() === (school?.name ?? "");

  function submitPassword() {
    if (!current || !next || !confirm) { toast.error("Fill in all password fields"); return; }
    if (!passwordsMatch) { toast.error("New password and confirmation do not match"); return; }
    toast.success("Password updated");
    setCurrent(""); setNext(""); setConfirm("");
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
              <Pill tone="navy">Principal</Pill>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Email</span>
              <span className="font-medium">{session?.email ?? "—"}</span>
            </div>
          </div>
        </SectionCard>

        <SectionCard
          title="Settlement account"
          description="Link your school's bank account so Paystack routes fee payments directly to you."
          actions={
            <Pill tone={subaccountReady ? "emerald" : "slate"}>
              {subaccountReady ? "Linked" : "Not linked"}
            </Pill>
          }
          className="lg:col-span-2"
        >
          {subaccountReady ? (
            <div className="flex items-center gap-3 rounded-lg border border-emerald/30 bg-emerald-soft/20 p-4">
              <CheckCircle2 className="size-5 text-emerald" />
              <div className="text-sm">
                <p className="font-medium">Payments route to your bank account</p>
                <p className="text-muted-foreground">
                  {school?.settlement_bank} · ••••{school?.account_number?.slice(-4)}
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-lg border border-hairline bg-secondary/30 p-4">
                <Building2 className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <p className="text-xs text-muted-foreground">
                  Until you link a settlement account, all fee payments go to the platform-level
                  Paystack account and must be settled to you manually. Link your bank to enable
                  automatic routing.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="bank-name">Bank name</Label>
                  <Input
                    id="bank-name"
                    placeholder="e.g. Access Bank"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="account-number">Account number</Label>
                  <Input
                    id="account-number"
                    inputMode="numeric"
                    placeholder="10-digit account number"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value.replace(/[^0-9]/g, ""))}
                    maxLength={10}
                  />
                </div>
              </div>
              <Button onClick={saveSettlementAccount} disabled={savingBank}>
                {savingBank ? (
                  <>
                    <Loader2 className="mr-1.5 size-4 animate-spin" /> Linking…
                  </>
                ) : (
                  <>
                    <Building2 className="mr-1.5 size-4" /> Link settlement account
                  </>
                )}
              </Button>
            </div>
          )}
        </SectionCard>

        <SectionCard title="Log out" description="Sign out of your principal account." className="lg:col-span-2">
          <p className="text-sm text-muted-foreground">
            You will need to sign in again to access this dashboard.
          </p>
          <LogoutButton
            redirectPath="/login"
            label="Log out"
            className="mt-3 justify-start rounded-lg border border-hairline bg-secondary/40 px-4 py-2.5 font-medium text-foreground hover:bg-secondary"
          />
        </SectionCard>

        <SectionCard title="Danger zone" description="Deleting your account removes access to this dashboard permanently." className="lg:col-span-2 border-destructive/30">
          <div className="flex flex-col items-start justify-between gap-4 rounded-lg border border-destructive/30 bg-destructive/5 p-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <div className="rounded-full bg-destructive/10 p-2.5"><ShieldAlert className="size-4 text-destructive" /></div>
              <div>
                <div className="text-sm font-medium">Delete account</div>
                <p className="mt-1 max-w-md text-xs text-muted-foreground">
                  This will permanently remove your principal account and access to {school?.name ?? "this school"}'s dashboard.
                </p>
              </div>
            </div>
            <AlertDialog onOpenChange={(open) => !open && setConfirmSchoolName("")}>
              <AlertDialogTrigger asChild><Button variant="destructive" className="shrink-0">Delete account</Button></AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete your account?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Type the school name exactly, <span className="font-medium text-foreground">{school?.name ?? ""}</span>, to confirm.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <div className="space-y-1.5 py-1">
                  <Label htmlFor="confirmSchool">School name</Label>
                  <Input id="confirmSchool" value={confirmSchoolName} onChange={(e) => setConfirmSchoolName(e.target.value)} placeholder={school?.name ?? ""} />
                </div>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction disabled={!canDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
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
