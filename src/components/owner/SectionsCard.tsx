import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { SectionCard } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getSectionsServer, setupSectionsServer, removeSectionHeadServer, type SectionInfo } from "@/lib/sections.server";
import { createStaffInvitationServer } from "@/lib/staff-invitation.server";

const TITLE = { primary: "Head Teacher (Primary)", secondary: "Principal (Secondary)" } as const;

/** Owner: split a combined school into sections and manage the Head Teacher. */
export function SectionsCard() {
  const [state, setState] = useState<{ combined: boolean; sections: SectionInfo[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: "", email: "" });

  async function load() {
    const r = await getSectionsServer();
    setState(r.ok ? { combined: r.combined, sections: r.sections } : null);
  }
  useEffect(() => { void load(); }, []);

  if (!state) return null;
  if (!state.combined || state.sections.length === 0) return null;

  async function setup() {
    setBusy(true);
    const r = await setupSectionsServer();
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    toast.success("Primary and Secondary sections created");
    window.location.reload();
  }
  async function invite(campusId: string) {
    if (!form.name.trim() || !form.email.trim()) return toast.error("Enter their name and email.");
    setBusy(true);
    const r = await createStaffInvitationServer({ data: { email: form.email.trim(), fullName: form.name.trim(), role: "principal", campusId, phone: null } });
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    toast.success(`Invitation sent to ${form.name.trim()}`, { description: "They set their own password. They will replace the current head once they accept." });
    setForm({ name: "", email: "" });
  }
  async function remove(campusId: string) {
    if (!confirm("Remove this person's access? They will no longer be able to sign in to this section.")) return;
    setBusy(true);
    const r = await removeSectionHeadServer({ data: { campusId } });
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    toast.success("Access removed");
    void load();
  }

  return (
    <SectionCard
      title="Primary and Secondary sections"
      description="Give the primary school its own Head Teacher. They run it day to day, and only you can appoint, remove or replace them."
    >
      {state.sections.length === 0 ? (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Your school teaches nursery, primary and secondary. Splitting it into two sections lets the Head Teacher see only primary
            pupils, classes and staff. Your existing classes and pupils move to the right section automatically.
          </p>
          <Button onClick={() => void setup()} disabled={busy}>
            {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : null} Set up sections
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          {state.sections.map((s) => (
            <div key={s.campusId} className="rounded-xl border border-hairline p-4">
              <p className="text-sm font-semibold">{s.name}</p>
              <p className="text-xs text-muted-foreground">{TITLE[s.section]}</p>
              <p className="mt-2 text-sm">
                {s.head ? <>{s.head.name} <span className="text-muted-foreground">· {s.head.email}</span></> : <span className="text-amber-700">Nobody appointed yet</span>}
              </p>
              {s.section === "primary" ? (
                <div className="mt-3 space-y-2">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input placeholder="Full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                    <Input placeholder="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" disabled={busy} onClick={() => void invite(s.campusId)}>
                      {s.head ? "Replace Head Teacher" : "Invite Head Teacher"}
                    </Button>
                    {s.head ? (
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => void remove(s.campusId)}>Remove access</Button>
                    ) : null}
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-xs text-muted-foreground">Led by your Principal (the school-wide principal).</p>
              )}
            </div>
          ))}
          <p className="text-xs text-muted-foreground">
            While a Head Teacher is in place, the Principal can monitor the Primary section but should leave its running to the Head.
            With no Head Teacher, the Principal looks after it.
          </p>
        </div>
      )}
    </SectionCard>
  );
}
