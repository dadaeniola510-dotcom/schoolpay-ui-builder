import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  AlertTriangle,
  Building2,
  GraduationCap,
  Users,
  Wallet,
  UserRoundX,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { StatCard, SectionCard, Pill, Money } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OWNER, PRINCIPAL, OWNER_STATS, ATTENDANCE_SUMMARY } from "@/lib/mock/owner";

export const Route = createFileRoute("/dashboard/owner/")({
  component: OwnerIndex,
  head: () => ({
    meta: [
      { title: "Owner Dashboard — SchoolPay Lite" },
      { name: "description", content: "View-only overview of your school's pupils, staff and fee collections." },
      { property: "og:title", content: "Owner Dashboard — SchoolPay Lite" },
      { property: "og:description", content: "View-only overview of your school's pupils, staff and fee collections." },
    ],
  }),
});

function OwnerIndex() {
  const [gracePeriod, setGracePeriod] = useState(false);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");

  const confirmed = confirmText.trim().toUpperCase() === "REPLACE";

  return (
    <div>
      <PageHeader
        title="Owner Dashboard"
        description={`${OWNER.school} · ${OWNER.location} · ${OWNER.term}`}
        actions={
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <Switch checked={gracePeriod} onCheckedChange={setGracePeriod} />
              Preview grace period
            </label>
            <Pill tone="emerald">
              <CheckCircle2 className="size-3" /> {OWNER.plan} · {OWNER.planStatus}
            </Pill>
          </div>
        }
      />

      {gracePeriod ? (
        <div className="animate-soft-fade mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-gold/40 bg-gold-soft px-4 py-3.5">
          <span className="rounded-full bg-card p-1.5">
            <AlertTriangle className="size-4 text-gold" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-gold-foreground">
              Your subscription is in its grace period — 6 days remaining.
            </p>
            <p className="mt-0.5 text-xs text-gold-foreground/80">
              Core records stay accessible, but new payments can't be recorded until the subscription is renewed.
            </p>
          </div>
          <Button size="sm" onClick={() => toast.success("Renewal request noted (demo only).")}>
            Renew subscription
          </Button>
        </div>
      ) : null}

      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard className="stagger-1" label="Pupils enrolled" value={OWNER_STATS.pupils} hint="Across 9 classes" tone="navy" />
          <StatCard className="stagger-2" label="Staff" value={OWNER_STATS.staffTotal} hint={`${OWNER_STATS.teachers} teachers`} tone="navy" />
          <StatCard
            className="stagger-3"
            label="Fees collected"
            value={<Money value={OWNER_STATS.collected} />}
            hint={`of ₦${OWNER_STATS.expected.toLocaleString("en-NG")} expected`}
            tone="emerald"
          />
          <StatCard
            className="stagger-4"
            label="Collection rate"
            value={`${OWNER_STATS.feeCollectionRate}%`}
            hint={`₦${OWNER_STATS.outstanding.toLocaleString("en-NG")} outstanding`}
            tone="gold"
          />
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <SectionCard title="Today at a glance" description="Attendance snapshot, updated each morning.">
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-lg border border-hairline bg-secondary/40 p-4">
                <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                  <GraduationCap className="size-3.5" /> Pupils present
                </div>
                <div className="numeric mt-2 text-2xl font-semibold text-emerald">
                  {ATTENDANCE_SUMMARY.presentToday}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {ATTENDANCE_SUMMARY.absentToday} absent
                </div>
              </div>
              <div className="rounded-lg border border-hairline bg-secondary/40 p-4">
                <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                  <Users className="size-3.5" /> Staff present
                </div>
                <div className="numeric mt-2 text-2xl font-semibold">
                  {ATTENDANCE_SUMMARY.staffPresent}
                  <span className="text-sm text-muted-foreground"> / {ATTENDANCE_SUMMARY.staffTotal}</span>
                </div>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            title="Report cards"
            description="Review pipeline for this term."
            actions={<Pill tone="gold">{OWNER_STATS.reportCardsPending} awaiting review</Pill>}
          >
            <div className="flex items-center gap-3 rounded-lg border border-hairline bg-secondary/40 p-4">
              <span className="rounded-full bg-gold-soft p-2">
                <Wallet className="size-4 text-gold" />
              </span>
              <p className="text-sm text-muted-foreground">
                {OWNER_STATS.reportCardsPending} report cards are waiting for the Principal's approval before
                publishing. Full details are on the Reports page.
              </p>
            </div>
          </SectionCard>
        </div>

        <SectionCard
          title="Principal"
          description="The account that runs day-to-day operations for your school."
        >
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-3">
              <span className="rounded-full bg-navy p-2.5">
                <Building2 className="size-4 text-navy-foreground" />
              </span>
              <div>
                <p className="text-sm font-medium">{PRINCIPAL.name}</p>
                <p className="text-xs text-muted-foreground">
                  Principal since {PRINCIPAL.since} · {PRINCIPAL.staffId}
                </p>
                <p className="text-xs text-muted-foreground">{PRINCIPAL.email}</p>
              </div>
            </div>
            <div className="ml-auto">
              <Dialog open={replaceOpen} onOpenChange={setReplaceOpen}>
                <DialogTrigger asChild>
                  <Button variant="destructive" size="sm">
                    <UserRoundX className="size-4" /> Replace Principal
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle className="font-display">Replace Principal</DialogTitle>
                    <DialogDescription>
                      This will revoke {PRINCIPAL.name}'s access and create a new Principal account. All school
                      records remain intact. This is the only action available to the Owner account.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-3 py-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="np-name">New principal's full name</Label>
                      <Input id="np-name" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Dr. Adaeze Okoro" />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="np-email">New principal's email</Label>
                      <Input id="np-email" type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="name@school.edu.ng" />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="np-confirm">
                        Type <span className="font-mono font-semibold">REPLACE</span> to confirm
                      </Label>
                      <Input id="np-confirm" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder="REPLACE" className="font-mono" />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setReplaceOpen(false)}>Cancel</Button>
                    <Button
                      variant="destructive"
                      disabled={!confirmed || !newName.trim() || !newEmail.trim()}
                      onClick={() => {
                        setReplaceOpen(false);
                        setConfirmText("");
                        setNewName("");
                        setNewEmail("");
                        toast.success(`Replacement request submitted for ${newName || "the new principal"} (demo only).`);
                      }}
                    >
                      Replace Principal
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
