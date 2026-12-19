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
  Mail,
  Clock,
  AlertCircle,
  UserPlus,
  RotateCcw,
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
import { createStaffInvitationServer, revokeStaffInvitationServer } from "@/lib/staff-invitation.server";
import { setPrincipalFeeAccessServer } from "@/lib/owner-settings.server";
import { assignCampusToStaffServer } from "@/lib/campus.server";
import { PaymentAccountSection } from "@/components/owner/PaymentAccountSection";
import { PaymentMethodsSection } from "@/components/owner/PaymentMethodsSection";
import {
  inviteLinkFor,
  useCampuses,
  useCampusPrincipals,
  useSchool,
  useSchoolPayments,
  useSchoolPupils,
  useSchoolStaff,
  useSchoolSubscription,
} from "@/lib/supabase-data";
import { Switch } from "@/components/ui/switch";
import { SetupChecklist } from "@/components/owner/SetupChecklist";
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
  const { data: campusPrincipals, reload: reloadPrincipals } = useCampusPrincipals(schoolId);
  const [campusSel, setCampusSel] = useState<CampusSelection>("all");

  // ── Phase 1: Campus-filtered statistics ────────────────────────────
  // Pupils: direct campus_id filter
  const campusPupils = filterByCampus(pupils ?? [], campusSel);

  // Staff: school-wide staff (campus_id=null) cover all campuses;
  // campus-specific staff only appear in their campus or "all".
  const campusStaff = (staff ?? []).filter((s) => {
    if (campusSel === "all") return true;
    return s.campusId === null || s.campusId === campusSel;
  });
  const campusTeachers = campusStaff.filter((s) => s.role === "teacher").length;

  // Payments: scope via pupil → campus_id.  Subscription payments
  // (payment_type === "subscription") have no pupil and are excluded from
  // campus-specific views (they're school-level, not campus-level).
  const pupilCampusMap = new Map<string, string>();
  for (const p of pupils ?? []) {
    if (p.campus_id) pupilCampusMap.set(p.id, p.campus_id);
  }
  const campusPayments = (payments ?? []).filter((p) => {
    if (campusSel === "all") return true;
    if (!p.pupil_id) return false; // subscription/fee-free payments
    return pupilCampusMap.get(p.pupil_id) === campusSel;
  });

  const collectedKobo = campusPayments
    .filter((p) => p.status === "success" && p.payment_type !== "subscription")
    .reduce((sum, p) => sum + p.amount_kobo, 0);
  const collectedNaira = collectedKobo / 100;

  const loading = pupils === null && staff === null;

  // ── Replace / Assign Principal dialog state ──────────────────────
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [replaceCampusId, setReplaceCampusId] = useState<string>("");
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  // ── Fee access toggle ──────────────────────────────────────────────
  const [feeAccess, setFeeAccess] = useState(false);
  const [feeAccessLoading, setFeeAccessLoading] = useState(true);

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

  // ── Phase 5: Create / Replace Principal invitation ────────────────
  // When replacing an existing principal, the new invitation is created
  // while the old principal is still active.  The old principal is revoked
  // automatically in completeStaffInviteServer when the new principal
  // accepts the invitation — never prematurely.
  async function createPrincipalInvite() {
    if (!schoolId) return;
    if (!newName.trim()) {
      toast.error("Enter the new principal's full name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail.trim())) {
      toast.error("Enter a valid email for the new principal.");
      return;
    }
    if (!replaceCampusId) {
      toast.error("Select a campus for the principal.");
      return;
    }

    setSending(true);
    try {
      const result = await createStaffInvitationServer({
        data: {
          email: newEmail.trim(),
          fullName: newName.trim(),
          role: "principal",
          campusId: replaceCampusId || null,
          phone: newPhone.trim() || null,
        },
      });
      if (result.ok) {
        setInviteCode(result.inviteCode);
        toast.success("Principal invitation sent. The current principal retains access until the new one accepts.");
        reloadPrincipals();
      } else {
        toast.error(result.error);
      }
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to create invitation.");
    }
    setSending(false);
  }

  async function handleRevokeInvite(code: string) {
    if (!schoolId) return;
    const r = await revokeStaffInvitationServer({ data: { schoolId, inviteCode: code } });
    if (!r.ok) { toast.error(r.error); return; }
    toast.success("Invitation revoked");
    reloadPrincipals();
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

      {!loading && staff ? (
        <SetupChecklist
          staff={staff}
          multiCampus={(campuses?.length ?? 0) >= 2}
          campusesWithoutPrincipal={(campuses ?? []).filter((c) => !staff.some((m) => m.role === "principal" && (m.campusId === c.id || !m.campusId))).length}
        />
      ) : null}

      {loading ? (
        <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading your school's data…
        </div>
      ) : (
        <div className="space-y-6">
          {/* ── Phase 1: Campus-filtered stat cards ────────────────── */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard className="stagger-1" label="Pupils enrolled" value={campusPupils.length} hint={campusSel === "all" ? "Across all classes" : "This campus"} tone="navy" />
            <StatCard className="stagger-2" label="Staff" value={campusStaff.length} hint={`${campusTeachers} teachers`} tone="navy" />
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
              value={campusPayments.length}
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
                  {campusStaff.length}
                </div>
              </div>
            </div>
          </SectionCard>

          {/* ── Phase 6: Per-campus Principal display ───────────────── */}
          {campuses && campuses.length >= 2 ? (
            <SectionCard
              title="Principals"
              description="The Principal assigned to each campus and their invitation status."
              actions={
                <Dialog open={replaceOpen} onOpenChange={(o) => { setReplaceOpen(o); if (!o) { setInviteCode(null); setNewName(""); setNewEmail(""); setReplaceCampusId(""); } }}>
                  <DialogTrigger asChild>
                    <Button size="sm" className="gap-1.5">
                      <UserPlus className="size-4" /> {campusPrincipals?.some((c) => c.status === "active") ? "Replace / Assign" : "Assign Principal"}
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle className="font-display">Assign or Replace Principal</DialogTitle>
                      <DialogDescription>
                        Generate a secure invitation for a new Principal. If the campus already has
                        an active Principal, they will retain access until the new Principal accepts
                        the invitation and completes verification. The old Principal's role is then
                        revoked automatically — they lose all school access but their account is preserved.
                      </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-3 py-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="np-campus">Campus</Label>
                        <select
                          id="np-campus"
                          value={replaceCampusId}
                          onChange={(e) => setReplaceCampusId(e.target.value)}
                          className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
                        >
                          <option value="">Select a campus…</option>
                          {campuses.map((c) => {
                            const cp = campusPrincipals?.find((p) => p.campusId === c.id);
                            const label = cp?.status === "active" ? `${c.name} (replace ${cp.principalName})` : c.name;
                            return <option key={c.id} value={c.id}>{label}</option>;
                          })}
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="np-name">Principal's full name</Label>
                        <Input id="np-name" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Dr. Adaeze Okoro" />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="np-email">Principal's email</Label>
                        <Input id="np-email" type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="name@school.edu.ng" />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="np-phone">Principal's phone (optional)</Label>
                        <Input id="np-phone" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} placeholder="e.g. 0803 123 4567" />
                      </div>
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
                      <Button variant="outline" onClick={() => { setReplaceOpen(false); setInviteCode(null); setReplaceCampusId(""); setNewPhone(""); }} disabled={sending}>Close</Button>
                      <Button onClick={createPrincipalInvite} disabled={sending || !replaceCampusId || !newName.trim() || !newEmail.trim()}>
                        {sending ? "Sending invite…" : "Send invitation"}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              }
            >
              <div className="space-y-2">
                {campusPrincipals?.map((cp) => {
                  const statusBadge =
                    cp.status === "active" ? (
                      <Pill tone="emerald">Active</Pill>
                    ) : cp.status === "pending" ? (
                      <Pill tone="gold"><Clock className="size-3" /> Invitation Pending</Pill>
                    ) : cp.status === "expired" ? (
                      <Pill tone="slate"><AlertCircle className="size-3" /> Invitation Expired</Pill>
                    ) : (
                      <Pill tone="slate">No Principal</Pill>
                    );
                  return (
                    <div
                      key={cp.campusId}
                      className="flex items-center justify-between rounded-lg border border-navy-10 bg-parchment/50 p-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-navy-5">
                          <Building2 className="size-5 text-muted-foreground" />
                        </div>
                        <div>
                          <p className="font-medium text-foreground">{cp.campusName}</p>
                          {cp.principalName ? (
                            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                              <Mail className="size-3" />
                              {titleCaseName(cp.principalName)} · {cp.principalEmail ?? "—"}
                              {cp.principalPhone ? ` · ${cp.principalPhone}` : ""}
                            </p>
                          ) : (
                            <p className="text-xs text-muted-foreground">No principal assigned</p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {statusBadge}
                        {cp.status === "expired" && cp.inviteCode && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-red-600 hover:bg-red-50"
                            onClick={() => handleRevokeInvite(cp.inviteCode!)}
                          >
                            Revoke
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
                {!campusPrincipals || campusPrincipals.length === 0 ? (
                  <div className="py-6 text-center text-sm text-muted-foreground">Loading principal status…</div>
                ) : null}
              </div>
            </SectionCard>
          ) : (
            /* Single-campus: show the simple principal card as before */
            <SectionCard title="Principal" description="The account that runs day-to-day operations for your school.">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-3">
                  <span className="rounded-full bg-navy p-2.5">
                    <Building2 className="size-4 text-foreground" />
                  </span>
                  <div>
                    <p className="text-sm font-medium">
                      {(() => {
                        const p = (staff ?? []).find((s) => s.role === "principal");
                        return p ? titleCaseName(p.fullName) : "No principal assigned";
                      })()}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {(() => {
                        const p = (staff ?? []).find((s) => s.role === "principal");
                        if (!p) return "—";
                        return [p.email ?? "—", p.phone].filter(Boolean).join(" · ");
                      })()}
                    </p>
                  </div>
                </div>
                <div className="ml-auto">
                  <Dialog open={replaceOpen} onOpenChange={(o) => { setReplaceOpen(o); if (!o) { setInviteCode(null); setNewName(""); setNewEmail(""); setNewPhone(""); setReplaceCampusId(""); } }}>
                    <DialogTrigger asChild>
                      <Button variant="destructive" size="sm">
                        <UserRoundX className="size-4" /> {(staff ?? []).some((s) => s.role === "principal") ? "Replace Principal" : "Assign Principal"}
                      </Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle className="font-display">Assign Principal</DialogTitle>
                        <DialogDescription>
                          Generate a new Principal invite. If there's an existing principal, they will
                          retain access until the new one accepts the invitation and completes verification.
                          The old Principal's role is then revoked — they lose all school access but their account is preserved.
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
                          <Label htmlFor="np-phone-sc">Principal's phone (optional)</Label>
                          <Input id="np-phone-sc" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} placeholder="e.g. 0803 123 4567" />
                        </div>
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
                        <Button variant="outline" onClick={() => { setReplaceOpen(false); setInviteCode(null); }} disabled={sending}>Close</Button>
                        <Button variant="destructive" onClick={async () => {
                          if (!schoolId) return;
                          if (!newName.trim()) { toast.error("Enter the new principal's full name."); return; }
                          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail.trim())) { toast.error("Enter a valid email."); return; }
                          setSending(true);
                          const result = await createStaffInvitationServer({ data: { email: newEmail.trim(), fullName: newName.trim(), role: "principal", campusId: null, phone: newPhone.trim() || null } });
                          setSending(false);
                          if (result.ok) { setInviteCode(result.inviteCode); toast.success("Invite link generated."); }
                          else toast.error(result.error);
                        }} disabled={sending}>
                          {sending ? "Sending…" : "Generate invite"}
                        </Button>
                      </DialogFooter>
                    </DialogContent>
                  </Dialog>
                </div>
              </div>
            </SectionCard>
          )}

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
