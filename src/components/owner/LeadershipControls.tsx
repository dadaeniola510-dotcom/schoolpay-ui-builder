/**
 * Who runs the school day to day.
 *  - Owner can also act as principal (same login, dashboards combine).
 *  - Or invite someone else as principal (single school) / School Manager
 *    (multi-campus). The invited person sets their own password.
 */
import { useEffect, useState } from "react";
import { Loader2, UserCog } from "lucide-react";
import { toast } from "sonner";

import { SectionCard } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { getOwnerLeadershipServer, setOwnerAlsoPrincipalServer } from "@/lib/leadership.server";
import { createStaffInvitationServer } from "@/lib/staff-invitation.server";

const inputClass =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none placeholder:text-muted-foreground/70";

export function LeadershipControls() {
  const [state, setState] = useState<{ alsoPrincipal: boolean; multiCampus: boolean; manager: { name: string; email: string } | null } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [inviting, setInviting] = useState(false);

  useEffect(() => {
    void getOwnerLeadershipServer().then((r) => {
      if (r.ok) setState({ alsoPrincipal: r.alsoPrincipal, multiCampus: r.multiCampus, manager: r.manager });
      setLoading(false);
    });
  }, []);

  if (loading) {
    return (
      <SectionCard title="Who runs the school">
        <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      </SectionCard>
    );
  }
  if (!state) return null;

  const multi = state.multiCampus;
  const roleName = multi ? "School Manager" : "Principal";

  async function toggle(enabled: boolean) {
    setSaving(true);
    const r = await setOwnerAlsoPrincipalServer({ data: { enabled } });
    setSaving(false);
    if (!r.ok) return toast.error(r.error);
    toast.success(enabled ? `You can now work as ${roleName} too` : `You are no longer acting as ${roleName}`, {
      description: "Reloading your dashboard…",
    });
    setTimeout(() => window.location.reload(), 900);
  }

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !email.trim()) return toast.error("Enter their name and email.");
    setInviting(true);
    const r = await createStaffInvitationServer({
      data: { email: email.trim(), fullName: name.trim(), role: "principal", campusId: null, phone: phone.trim() || null },
    });
    setInviting(false);
    if (!r.ok) return toast.error(r.error);
    toast.success(`Invitation sent to ${name.trim()}`, {
      description: "They will open the link, create their own password and sign in.",
    });
    setName("");
    setEmail("");
    setPhone("");
  }

  return (
    <SectionCard
      title="Who runs the school"
      description={
        multi
          ? "Each campus has its own principal (add them under Campuses). A School Manager is optional: one person who oversees all principals."
          : "Your school has one principal. If that is you, switch it on. Otherwise invite them."
      }
    >
      <div className="flex items-start justify-between gap-4 rounded-lg border border-hairline p-4">
        <div>
          <p className="text-sm font-medium">{multi ? "I am also the School Manager" : "I am also the principal"}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Uses your same login. Your dashboard gains the {roleName.toLowerCase()} tools and you can switch between the two views.
          </p>
        </div>
        <Switch checked={state.alsoPrincipal} disabled={saving} onCheckedChange={(v) => void toggle(v)} aria-label="Also act as principal" />
      </div>

      {state.manager ? (
        <p className="mt-4 rounded-lg bg-secondary/40 p-3 text-sm">
          <UserCog className="mr-1.5 inline size-4" />
          {roleName}: <strong>{state.manager.name}</strong> {state.manager.email ? `(${state.manager.email})` : ""}
        </p>
      ) : null}

      <form onSubmit={invite} className="mt-5 space-y-3">
        <p className="text-sm font-medium">{multi ? "Invite a School Manager" : "Invite a principal"}</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <input className={inputClass} placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} />
          <input className={inputClass} type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input className={inputClass} type="tel" placeholder="Phone (optional)" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        <p className="text-xs text-muted-foreground">
          Inviting someone replaces {state.alsoPrincipal ? "your own " : "the current "}{roleName.toLowerCase()} access once they accept.
        </p>
        <Button type="submit" disabled={inviting}>{inviting ? "Sending…" : "Send invitation"}</Button>
      </form>
    </SectionCard>
  );
}
