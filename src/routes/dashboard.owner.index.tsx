import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  Building2,
  Copy,
  GraduationCap,
  Users,
  Wallet,
  UserRoundX,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { StatCard, SectionCard, Pill, Money } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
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
import { useAuth } from "@/lib/auth-context";
import { titleCaseName } from "@/lib/dashboard-utils";
import { sendPrincipalInviteServer } from "@/lib/invite.server";
import { setPrincipalFeeAccessServer } from "@/lib/owner-settings.server";
import { assignCampusToStaffServer } from "@/lib/campus.server";
import { PaymentAccountSection } from "@/components/owner/PaymentAccountSection";
import { PaymentMethodsSection } from "@/components/owner/PaymentMethodsSection";
import {
  generateInviteCode,
  inviteLinkFor,
  useCampuses,
  useSchool,
  useSchoolPayments,
  useSchoolPupils,
  useSchoolStaff,
  useSchoolSubscription,
} from "@/lib/supabase-data";
import { Switch } from "@/components/ui/switch";
import { CampusSwitcher, filterByCampus, type CampusSelection } from "@/components/owner/CampusSwitcher";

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
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;

  const { data: pupils } = useSchoolPupils(schoolId);
  const { data: staff } = useSchoolStaff(schoolId);
  const { data: payments } = useSchoolPayments(schoolId);
  const { data: subscription } = useSchoolSubscription(schoolId);
  const { data: school } = useSchool(schoolId);
  const { data: campuses } = useCampuses(schoolId);
  const [campusSel, setCampusSel] = useState<CampusSelection>("all");

  const campusPupils = filterByCampus(pupils ?? [], campusSel);

  const [replaceOpen, setReplaceOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newCampusId, setNewCampusId] = useState<string>("");
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [feeAccess, setFeeAccess] = useState(false);
  const [feeAccessLoading, setFeeAccessLoading] = useState(true);

  const teachers = (staff ?? []).filter((s) => s.role === "teacher").length;
  const collectedKobo = (payments ?? [])
    .filter((p) => p.status === "success" && p.payment_type !== "subscription")
    .reduce((sum, p) => sum + p.amount_kobo, 0);
  const collectedNaira = collectedKobo / 100;
  const principal = (staff ?? []).find((s) => s.role === "principal");

  const loading = pupils === null && staff === null;

  // Load principal_fee_access from school record
  useEffect(() => {
    if (school) {
      setFeeAccess((school as any).principal_fee_access ?? false);
      setFeeAccessLoading(false);
    }
  }, [school]);

  async function toggleFeeAccess(enabled: boolean) {
    if (!schoolId) return;
    setFeeAccess(enabled);
    const r = await setPrincipalFeeAccessServer({ data: { schoolId, enabled } });
    if (!r.ok) {
      toast.error(r.error);
      setFeeAccess(!enabled); // revert
    } else {
      toast.success(enabled ? "Principal can now manage fees" : "Principal fee access revoked");
    }
  }

  async function replacePrincipal() {
    if (!schoolId) return;
    if (!newName.trim()) {
      toast.error("Enter the new principal's full name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail.trim())) {
      toast.error("Enter a valid email for the new principal.");
      return;
    }

    setSending(true);
    const code = generateInviteCode("principal");
    const link = inviteLinkFor(code, schoolId);
    setInviteCode(code);

    try {
      const result = await sendPrincipalInviteServer({
        data: {
          principalName: newName.trim(),
          principalEmail: newEmail.trim(),
          schoolId,
          inviteLink: link,
          campusId: newCampusId || null,
        },
      });
      if (result.ok) {
        toast.success("Invite email sent to " + newEmail.trim() + ". Share the link below as a backup.");
      } else {
        toast.error(result.error);
      }
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to send invite email. The invite link below still works.");
    }
    setSending(false);
  }

  return (
    <div>
      <PageHeader
        title="Owner Dashboard"
        description="Overview of your school's pupils, staff and fee collections."
        actions={
          <div className="flex items-center gap-3">
            {campuses && campuses.length >= 2 && (
              <CampusSwitcher
                campuses={campuses}
                selected={campusSel}
                onSelect={setCampusSel}
              />
            )}
            {subscription ? (
              <Pill tone={subscription.status === "active" ? "emerald" : "gold"}>
                <CheckCircle2 className="size-3" /> {subscription.plan} · {subscription.status}
              </Pill>
            ) : null}
          </div>
        }
      />

      {loading ? (
        <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading your school's data…
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard className="stagger-1" label="Pupils enrolled" value={campusPupils.length} hint={campusSel === "all" ? "Across all classes" : "This campus"} tone="navy" />
            <StatCard className="stagger-2" label="Staff" value={staff?.length ?? 0} hint={`${teachers} teachers`} tone="navy" />
            <StatCard
              className="stagger-3"
              label="Fees collected"
              value={<Money value={collectedNaira} />}
              hint="From recorded payments"
              tone="emerald"
            />
            <StatCard
              className="stagger-4"
              label="Payments recorded"
              value={payments?.length ?? 0}
              hint="All-time transactions"
              tone="gold"
            />
          </div>

          <SectionCard title="Today at a glance" description="A live snapshot from your school's records.">
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-lg border border-hairline bg-secondary/40 p-4">
                <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                  <GraduationCap className="size-3.5" /> Pupils
                </div>
                <div className="numeric mt-2 text-2xl font-semibold text-emerald">
                  {campusPupils.length}
                </div>
              </div>
              <div className="rounded-lg border border-hairline bg-secondary/40 p-4">
                <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                  <Users className="size-3.5" /> Staff
                </div>
                <div className="numeric mt-2 text-2xl font-semibold">
                  {staff?.length ?? 0}
                </div>
              </div>
            </div>
          </SectionCard>

          <SectionCard title="Principal" description="The account that runs day-to-day operations for your school.">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-3">
                <span className="rounded-full bg-navy p-2.5">
                  <Building2 className="size-4 text-navy-foreground" />
                </span>
                <div>
                  <p className="text-sm font-medium">
                    {principal ? titleCaseName(principal.fullName) : "No principal assigned"}
                  </p>
                  <p className="text-xs text-muted-foreground">{principal?.email ?? "—"}</p>
                </div>
              </div>
              <div className="ml-auto">
                <Dialog open={replaceOpen} onOpenChange={setReplaceOpen}>
                  <DialogTrigger asChild>
                    <Button variant="destructive" size="sm">
                      <UserRoundX className="size-4" /> {principal ? "Replace Principal" : "Assign Principal"}
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle className="font-display">{principal ? "Replace Principal" : "Assign Principal"}</DialogTitle>
                      <DialogDescription>
                        Generate a new Principal invite link. The current principal's access is revoked
                        separately by platform admin. All school records remain intact.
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
                      {campuses && campuses.length >= 2 && (
                        <div className="space-y-1.5">
                          <Label htmlFor="np-campus">Campus</Label>
                          <select
                            id="np-campus"
                            value={newCampusId}
                            onChange={(e) => setNewCampusId(e.target.value)}
                            className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
                          >
                            <option value="">All Campuses (school-wide)</option>
                            {campuses.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name} ({c.campus_code})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      {inviteCode && schoolId ? (
                        <div className="rounded-lg border border-hairline bg-secondary/40 p-3 text-sm">
                          <p className="font-medium">Invite link generated:</p>
                          <div className="mt-1 flex items-center gap-2">
                            <p className="flex-1 break-all text-xs text-muted-foreground">
                              {inviteLinkFor(inviteCode, schoolId)}
                            </p>
                            <Button
                              variant="outline"
                              size="icon"
                              className="shrink-0"
                              onClick={() => {
                                navigator.clipboard?.writeText(inviteLinkFor(inviteCode, schoolId)).catch(() => {});
                                toast.success("Invite link copied");
                              }}
                              aria-label="Copy invite link"
                            >
                              <Copy className="size-3.5" />
                            </Button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                    <DialogFooter>
                      <Button variant="outline" onClick={() => { setReplaceOpen(false); setInviteCode(null); setNewCampusId(""); }} disabled={sending}>Close</Button>
                      <Button variant="destructive" onClick={replacePrincipal} disabled={sending}>
                        {sending ? "Sending invite…" : "Generate invite"}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>
            </div>
          </SectionCard>

          <SectionCard title="Permissions" description="Control what your principal can access.">
            <div className="flex items-center justify-between gap-4 rounded-lg border border-hairline bg-secondary/40 p-4">
              <div className="flex-1">
                <p className="text-sm font-medium">Allow Principal to manage school fees</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  When OFF, only Finance Staff and the Owner can manage fee structures, fee amounts,
                  and fee overrides. When ON, the principal gets full fee management access.
                </p>
              </div>
              <Switch
                checked={feeAccess}
                onCheckedChange={toggleFeeAccess}
                disabled={feeAccessLoading}
              />
            </div>
          </SectionCard>

          <PaymentAccountSection schoolId={schoolId ?? ""} businessName={school?.name ?? null} />
          <PaymentMethodsSection schoolId={schoolId ?? ""} />
        </div>
      )}
    </div>
  );
}
