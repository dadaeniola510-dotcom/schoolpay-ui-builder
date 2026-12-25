import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { changeMyPasswordServer } from "@/lib/account.server";
import { getMessagingConsentServer, saveMessagingConsentServer } from "@/lib/messaging.server";
import { createFileRoute } from "@tanstack/react-router";
import { Plus, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AddChildDialog } from "@/components/parent/add-child-dialog";
import { LogoutButton } from "@/components/dashboard/LogoutButton";
import { DeleteAccountDialog } from "@/components/dashboard/DeleteAccountDialog";
import { useAuth } from "@/lib/auth-context";
import { useParent } from "@/components/parent/context";
import { Reveal, SectionHeading, StatusPill } from "@/components/parent/primitives";

export const Route = createFileRoute("/parent/settings")({
  head: () => ({
    meta: [
      { title: "Account Settings — SchoolPay Lite Parent" },
      {
        name: "description",
        content: "Change your password, link another child, or close your parent login.",
      },
      { property: "og:title", content: "Account Settings — SchoolPay Lite Parent" },
      {
        property: "og:description",
        content: "Change your password, link another child, or close your parent login.",
      },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const { children } = useParent();
  const { session } = useAuth();
  const [saved, setSaved] = useState(false);
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [pwBusy, setPwBusy] = useState(false);
  const [smsOk, setSmsOk] = useState(false);
  const [waOk, setWaOk] = useState(false);

  useEffect(() => {
    getMessagingConsentServer()
      .then((r) => {
        if (r.ok) {
          setSmsOk(r.sms);
          setWaOk(r.whatsapp);
        }
      })
      .catch(() => {});
  }, []);

  async function saveConsent(sms: boolean, wa: boolean) {
    setSmsOk(sms);
    setWaOk(wa);
    const r = await saveMessagingConsentServer({ data: { sms, whatsapp: wa } }).catch(() => null);
    if (!r || !r.ok) toast.error("Could not save your choice. Try again.");
    else toast.success("Saved");
  }

  async function changePassword() {
    if (pw.next.length < 8) return toast.error("The new password must be at least 8 characters.");
    if (pw.next !== pw.confirm) return toast.error("New password and confirmation do not match.");
    setPwBusy(true);
    const r = await changeMyPasswordServer({ data: { current: pw.current, next: pw.next } }).catch(() => null);
    setPwBusy(false);
    if (!r || !r.ok) return toast.error(r && !r.ok ? r.error : "Could not update the password.");
    setSaved(true);
    setPw({ current: "", next: "", confirm: "" });
    toast.success("Password updated");
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-8">
      <SectionHeading title="Account settings" subtitle={`${session?.name ?? ""} · ${session?.email ?? ""}`} />

      <section className="space-y-4 rounded-2xl border border-slate/15 bg-white p-5 card-elevate">
        <h3 className="font-display text-lg text-navy">Messages from the school</h3>
        <p className="text-sm text-slate">
          You always get free notifications in this app. If you also want text messages about fees or absences, tick below. You can change this any time.
        </p>
        <label className="flex items-center justify-between gap-4 rounded-xl border border-slate/15 px-4 py-3 text-sm text-navy">
          <span>I agree to receive SMS from my child's school</span>
          <Switch checked={smsOk} onCheckedChange={(v) => void saveConsent(v, waOk)} />
        </label>
        <label className="flex items-center justify-between gap-4 rounded-xl border border-slate/15 px-4 py-3 text-sm text-navy">
          <span>I agree to receive WhatsApp messages (coming soon)</span>
          <Switch checked={waOk} onCheckedChange={(v) => void saveConsent(smsOk, v)} />
        </label>
      </section>

      <section className="space-y-4 rounded-2xl border border-slate/15 bg-white p-5 card-elevate">
        <h3 className="font-display text-lg text-navy">Change password</h3>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void changePassword();
          }}
        >
          {[
            { id: "current", label: "Current password" },
            { id: "next", label: "New password" },
            { id: "confirm", label: "Confirm new password" },
          ].map((field) => (
            <div key={field.id} className="space-y-2">
              <Label htmlFor={field.id} className="text-navy">
                {field.label}
              </Label>
              <Input
                id={field.id}
                type="password"
                required
                value={pw[field.id as "current" | "next" | "confirm"]}
                onChange={(e) => setPw((v) => ({ ...v, [field.id]: e.target.value }))}
                className="h-12 border-slate/30 bg-parchment text-navy"
              />
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="submit"
              disabled={pwBusy}
              className="h-12 rounded-xl bg-navy px-6 text-parchment hover:bg-navy-soft"
            >
              {pwBusy ? "Updating…" : "Update password"}
            </Button>
            {saved ? <StatusPill label="Saved" tone="good" /> : null}
          </div>
        </form>
      </section>

      <Reveal>
        <section className="space-y-4 rounded-2xl border border-slate/15 bg-white p-5 card-elevate">
          <h3 className="font-display text-lg text-navy">Log out</h3>
          <p className="text-sm text-slate">
            Sign out of your parent account. You'll need to sign in again to access fees, reports and reminders.
          </p>
          <LogoutButton
            redirectPath="/login"
            className="justify-start rounded-xl border border-slate/30 bg-white px-5 text-navy hover:bg-slate/10"
          />
        </section>
      </Reveal>

      <Reveal delay={40}>
        <section className="space-y-4 rounded-2xl border border-slate/15 bg-white p-5 card-elevate">
          <SectionHeading
            title="Linked children"
            subtitle="Each child is confirmed by the school before records appear."
            action={
              <AddChildDialog
                trigger={
                  <Button className="rounded-xl bg-brass text-navy hover:bg-brass/90">
                    <Plus className="mr-2 h-4 w-4" /> Add another child
                  </Button>
                }
              />
            }
          />
          <ul className="divide-y divide-slate/12">
            {children.map((child) => (
              <li
                key={child.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-navy">{child.name}</p>
                  <p className="truncate font-mono text-xs text-slate">
                    {child.studentId} · {child.className}
                  </p>
                </div>
                <StatusPill label="Verified" tone="gold" />
              </li>
            ))}
          </ul>
        </section>
      </Reveal>

      <Reveal delay={80}>
        <section className="space-y-4 rounded-2xl border border-destructive/30 bg-white p-5 card-elevate">
          <h3 className="flex items-center gap-2 font-display text-lg text-navy">
            <ShieldAlert className="h-5 w-5 shrink-0 text-destructive" /> Danger zone
          </h3>
          <p className="text-sm text-slate">
            Deleting removes only your parent login and its access to these records. Your child's
            school records, fees history and report cards stay with the school and are not deleted.
            This action is permanent and cannot be undone.
          </p>
          <DeleteAccountDialog triggerLabel="Delete my parent login" accountLabel="your parent" />
        </section>
      </Reveal>
    </div>
  );
}
