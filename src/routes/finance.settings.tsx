import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { changeMyPasswordServer } from "@/lib/account.server";
import { Eye, EyeOff, ShieldCheck, Info } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, Pill } from "@/components/dashboard/primitives";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-context";
import { useSchool } from "@/lib/supabase-data";
import { DeleteAccountDialog } from "@/components/dashboard/DeleteAccountDialog";

export const Route = createFileRoute("/finance/settings")({
  head: () => ({
    meta: [
      { title: "Account Settings · SchoolPay Lite" },
      { name: "description", content: "Manage your bursar account password and profile." },
      { property: "og:title", content: "Account Settings · SchoolPay Lite" },
      { property: "og:description", content: "Manage your bursar account password and profile." },
    ],
  }),
  component: FinanceSettings,
});

function strength(pw: string): { label: string; tone: "danger" | "gold" | "emerald"; score: number } {
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  if (score <= 1) return { label: "Weak", tone: "danger", score };
  if (score <= 2) return { label: "Fair", tone: "gold", score };
  if (score === 3) return { label: "Good", tone: "gold", score };
  return { label: "Strong", tone: "emerald", score };
}

function FinanceSettings() {
  const { session } = useAuth();
  const { data: school } = useSchool(session?.schoolId ?? null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNext, setShowNext] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const s = useMemo(() => strength(next), [next]);
  const matches = confirm.length > 0 && confirm === next;
  const mismatch = confirm.length > 0 && confirm !== next;

  async function submit() {
    if (!current) { toast.error("Enter your current password."); return; }
    if (!next || s.score < 2) { toast.error("Choose a stronger new password."); return; }
    if (!matches) { toast.error("New password and confirmation do not match."); return; }
    const r = await changeMyPasswordServer({ data: { current, next } }).catch(() => null);
    if (!r || !r.ok) { toast.error(r && !r.ok ? r.error : "Could not update the password."); return; }
    toast.success("Password updated.");
    setCurrent(""); setNext(""); setConfirm("");
  }

  return (
    <div>
      <PageHeader title="Account Settings" description="Update your password and review your profile." />

      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <SectionCard title="Change password" description="Use a strong password you don't use elsewhere.">
          <div className="space-y-4">
            <PasswordField id="current" label="Current password" value={current} onChange={setCurrent} show={showCurrent} onToggle={() => setShowCurrent((v) => !v)} />
            <PasswordField id="new" label="New password" value={next} onChange={setNext} show={showNext} onToggle={() => setShowNext((v) => !v)} />
            {next.length > 0 ? (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-muted-foreground">Strength:</span>
                <Pill tone={s.tone}>{s.label}</Pill>
              </div>
            ) : null}
            <PasswordField id="confirm" label="Confirm new password" value={confirm} onChange={setConfirm} show={showConfirm} onToggle={() => setShowConfirm((v) => !v)} />
            {mismatch ? <p className="text-xs text-destructive">Passwords do not match.</p> : matches ? <p className="text-xs text-emerald">Passwords match.</p> : null}
            <Button onClick={submit} className="w-full sm:w-auto">Update password</Button>
          </div>
        </SectionCard>

        <div className="space-y-6">
          <SectionCard title="Profile">
            <dl className="space-y-3 text-sm">
              <Row label="Name" value={session?.name ?? "—"} />
              <Row label="Role" value="Finance Staff" />
              <Row label="School" value={school?.name ?? "—"} />
              <Row label="Email" value={session?.email ?? "—"} />
            </dl>
          </SectionCard>

          <div className="flex items-start gap-3 rounded-xl border border-hairline bg-secondary/40 p-4 text-sm text-muted-foreground">
            <Info className="mt-0.5 size-4 shrink-0 text-gold" />
            <p>Permissions and access levels for this account are managed by the Principal.</p>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="size-3.5 text-emerald" />
            Account verified for finance records only.
          </div>
        </div>
        <SectionCard title="Danger zone" description="Account deletion is permanent and cannot be undone." className="lg:col-span-2 border-destructive/30">
          <div className="flex flex-col items-start justify-between gap-4 rounded-lg border border-destructive/30 bg-destructive/5 p-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <ShieldCheck className="size-5 shrink-0 text-destructive" />
              <div>
                <div className="text-sm font-medium">Delete account</div>
                <p className="mt-1 max-w-md text-xs text-muted-foreground">
                  Permanently removes your finance staff login and personal data. School and financial records are preserved.
                </p>
              </div>
            </div>
            <DeleteAccountDialog triggerLabel="Delete my account" accountLabel="your finance staff" />
          </div>
        </SectionCard>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between border-b border-hairline pb-2.5 last:border-0 last:pb-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}

function PasswordField({ id, label, value, onChange, show, onToggle }: { id: string; label: string; value: string; onChange: (v: string) => void; show: boolean; onToggle: () => void }) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <div className="relative mt-1.5">
        <Input id={id} type={show ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} className="pr-9" />
        <button type="button" onClick={onToggle} aria-label={show ? "Hide password" : "Show password"} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
          {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
    </div>
  );
}
