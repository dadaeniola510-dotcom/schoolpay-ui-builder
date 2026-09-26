/**
 * Campus management UI for the Owner settings page.
 * Owners can add new campuses and archive existing ones (soft-delete).
 * Main Campus cannot be archived. Campuses with pupils/classes attached
 * cannot be archived until those are reassigned.
 *
 * Phase 3: The "Add Campus" dialog now collects an optional Principal
 * name + email.  After campus creation, the existing secure staff invitation
 * system is used to send the invitation — no second invitation mechanism.
 */
import { useState } from "react";
import { Building2, Plus, Archive, MapPin, Loader2, UserCheck, AlertCircle } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  createCampusServer,
  archiveCampusServer,
} from "@/lib/campus.server";
import { createStaffInvitationServer } from "@/lib/staff-invitation.server";
import { useCampuses, useCampusPrincipals, useSchoolStaff } from "@/lib/supabase-data";

export function CampusManagement({ schoolId }: { schoolId: string }) {
  const { data: campuses, loading, reload } = useCampuses(schoolId);
  const { data: staff } = useSchoolStaff(schoolId, "principal");
  const { data: campusPrincipals, reload: reloadPrincipals } = useCampusPrincipals(schoolId);

  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [principalName, setPrincipalName] = useState("");
  const [principalEmail, setPrincipalEmail] = useState("");
  const [principalPhone, setPrincipalPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [archivingId, setArchivingId] = useState<string | null>(null);

  async function handleAdd() {
    if (!name.trim()) return;
    setSaving(true);

    // Step 1: Create the campus atomically.
    const campusResult = await createCampusServer({ data: { schoolId, name, address } });
    if (!campusResult.ok) {
      setSaving(false);
      toast.error(campusResult.error);
      return;
    }

    const campus = campusResult.campus;
    toast.success("Campus created", {
      description: `${campus.name} (${campus.campus_code})`,
    });

    // Step 2: If principal details were provided, create a secure invitation
    // using the EXISTING staff invitation system.  The invitation is tied to
    // the correct school, the new campus, and the PRINCIPAL role — all
    // derived server-side, never from the browser.
    if (principalName.trim() && principalEmail.trim()) {
      const inviteResult = await createStaffInvitationServer({
        data: {
          email: principalEmail.trim(),
          fullName: principalName.trim(),
          role: "principal",
          campusId: campus.id,
          phone: principalPhone.trim() || null,
        },
      });
      if (inviteResult.ok) {
        toast.success("Principal invitation sent", {
          description: `${principalName.trim()} will receive an email to join as Principal of ${campus.name}.`,
        });
        reloadPrincipals();
      } else {
        // Campus was created but invitation failed — report clearly.
        // The campus exists; the owner can invite the principal later
        // from the dashboard.  This is the safe compensating strategy.
        toast.warning("Campus created, but invitation failed", {
          description: inviteResult.error + " — You can invite the Principal later from the Owner Dashboard.",
        });
      }
    }

    setName("");
    setAddress("");
    setPrincipalName("");
    setPrincipalEmail("");
    setPrincipalPhone("");
    setSaving(false);
    setAddOpen(false);
    reload();
  }

  async function handleArchive(campusId: string) {
    setArchivingId(campusId);
    const r = await archiveCampusServer({ data: { schoolId, campusId } });
    setArchivingId(null);
    if (!r.ok) {
      toast.error(r.error);
      return;
    }
    toast.success("Campus archived");
    reload();
  }

  // Map campus_id → principal status from the server-side query
  function principalInfoForCampus(campusId: string) {
    return campusPrincipals?.find((p) => p.campusId === campusId);
  }

  // Fallback to school-wide principal lookup (for single-campus schools
  // where getCampusPrincipalsServer may not have been called yet)
  const campusPrincipalsMap = new Map<string, string>();
  const schoolWidePrincipals: string[] = [];
  for (const s of staff ?? []) {
    if (s.role !== "principal") continue;
    if (s.campusId) {
      campusPrincipalsMap.set(s.campusId, s.fullName ?? "Unnamed");
    } else {
      schoolWidePrincipals.push(s.fullName ?? "Unnamed");
    }
  }

  return (
    <div>
      <PageHeader
        title="Campuses"
        description="Manage your school's campuses. Single-campus schools see no campus UI elsewhere — add a second campus here when you expand."
      />

      <SectionCard>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-navy-foreground">
            Active Campuses ({campuses?.length ?? 0})
          </h3>
          <Dialog open={addOpen} onOpenChange={setAddOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="gap-1.5">
                <Plus className="h-4 w-4" />
                Add Campus
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add New Campus</DialogTitle>
                <DialogDescription>
                  A campus code is auto-generated from the name. You can optionally
                  invite a Principal for this campus — they'll receive a secure email
                  with an invitation link.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-2">
                <div className="space-y-1.5">
                  <Label htmlFor="campus-name">Campus name</Label>
                  <Input
                    id="campus-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Annex Campus"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="campus-address">Address (optional)</Label>
                  <Input
                    id="campus-address"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Street address of the campus"
                  />
                </div>
                <div className="border-t border-hairline pt-4">
                  <p className="mb-3 text-sm font-medium">Principal (optional)</p>
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="principal-name">Principal full name</Label>
                      <Input
                        id="principal-name"
                        value={principalName}
                        onChange={(e) => setPrincipalName(e.target.value)}
                        placeholder="e.g. Dr. Adaeze Okoro"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="principal-email">Principal email</Label>
                      <Input
                        id="principal-email"
                        type="email"
                        value={principalEmail}
                        onChange={(e) => setPrincipalEmail(e.target.value)}
                        placeholder="name@school.edu.ng"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="principal-phone">Principal phone (optional)</Label>
                      <Input
                        id="principal-phone"
                        value={principalPhone}
                        onChange={(e) => setPrincipalPhone(e.target.value)}
                        placeholder="e.g. 0803 123 4567"
                      />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      The Principal will receive a secure invitation email tied to this campus.
                      They must verify their email with an OTP to activate their account.
                    </p>
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setAddOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleAdd} disabled={saving || !name.trim()}>
                  {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Create Campus
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 py-8 text-sm text-navy-foreground/50">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading campuses…
          </div>
        ) : campuses && campuses.length > 0 ? (
          <div className="space-y-2">
            {campuses.map((c) => {
              const info = principalInfoForCampus(c.id);
              const principalName = info?.principalName ?? campusPrincipalsMap.get(c.id) ?? (schoolWidePrincipals.length > 0 ? schoolWidePrincipals[0] : null);
              const principalStatus = info?.status ?? (principalName ? "active" : "none");

              return (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-lg border border-navy-10 bg-parchment/50 p-3"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-navy-5">
                      <Building2 className="h-5 w-5 text-navy-foreground/60" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-navy-foreground">{c.name}</p>
                        {c.is_main_campus && (
                          <span className="rounded-full bg-brass-gold/15 px-2 py-0.5 text-xs font-medium text-brass-gold-dark">
                            Main Campus
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-xs text-navy-foreground/55">
                        <span className="font-mono">{c.campus_code}</span>
                        {c.address && (
                          <span className="flex items-center gap-1">
                            <MapPin className="h-3 w-3" />
                            {c.address}
                          </span>
                        )}
                      </div>
                      {principalName ? (
                        <span className="mt-1 flex items-center gap-1 text-xs text-emerald-600">
                          <UserCheck className="h-3 w-3" />
                          Principal: {principalName}
                          {principalStatus === "pending" && " (invitation pending)"}
                          {principalStatus === "expired" && " (invitation expired)"}
                        </span>
                      ) : (
                        <span className="mt-1 flex items-center gap-1 text-xs text-amber-600">
                          <AlertCircle className="h-3 w-3" />
                          No Principal assigned
                        </span>
                      )}
                    </div>
                  </div>
                  {!c.is_main_campus && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleArchive(c.id)}
                      disabled={archivingId === c.id}
                      className="text-red-600 hover:text-red-700 hover:bg-red-50"
                    >
                      {archivingId === c.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Archive className="h-4 w-4" />
                      )}
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="py-8 text-center text-sm text-navy-foreground/50">
            No campuses found. Every school should have a Main Campus.
          </div>
        )}
      </SectionCard>
    </div>
  );
}
