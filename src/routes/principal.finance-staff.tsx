import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { Copy, Check, Wallet, Mail } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, DataToggleNote } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuth } from "@/lib/auth-context";
import { inviteLinkFor, useSchoolStaff } from "@/lib/supabase-data";
import { createStaffInvitationServer } from "@/lib/staff-invitation.server";

export const Route = createFileRoute("/principal/finance-staff")({
  head: () => ({
    meta: [
      { title: "Finance Staff — SchoolPay Lite" },
      { name: "description", content: "Invite and manage finance staff accounts." },
      { property: "og:title", content: "Finance Staff — SchoolPay Lite" },
      { property: "og:description", content: "Invite and manage finance staff accounts." },
    ],
  }),
  component: FinanceStaffPage,
});

function FinanceStaffPage() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: staff, loading } = useSchoolStaff(schoolId, "finance_staff");

  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [inviteBusy, setInviteBusy] = useState(false);
  const link = inviteCode && schoolId ? inviteLinkFor(inviteCode, schoolId) : "";

  async function handleCreateInvite() {
    if (!schoolId) return;
    if (!inviteName.trim()) {
      toast.error("Enter the staff member's full name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inviteEmail.trim())) {
      toast.error("Enter a valid email address.");
      return;
    }
    setInviteBusy(true);
    const result = await createStaffInvitationServer({
      data: { email: inviteEmail.trim(), fullName: inviteName.trim(), role: "finance_staff" },
    });
    setInviteBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setInviteCode(result.inviteCode);
    toast.success("Invite link generated. Share it with the finance staff member.");
  }

  function copyCode() {
    if (!link) return;
    navigator.clipboard?.writeText(link).catch(() => {});
    toast.success("Invite link copied");
  }

  return (
    <div>
      <PageHeader title="Finance Staff" description="Manage the bursary team who record payments on your behalf." />

      <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
        <SectionCard
          title="Finance staff invite"
          description="Create an invite link for bursary staff. They'll verify their email before joining."
        >
          {inviteCode ? (
            <div className="space-y-3">
              <div className="rounded-lg border border-hairline bg-secondary/40 p-3">
                <p className="font-medium text-sm">Invite link generated:</p>
                <div className="mt-1 flex items-center gap-2">
                  <p className="flex-1 break-all text-xs text-muted-foreground">{link}</p>
                  <Button variant="outline" size="icon" className="shrink-0" onClick={copyCode} aria-label="Copy link">
                    <Copy className="size-3.5" />
                  </Button>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => { setInviteCode(null); setInviteName(""); setInviteEmail(""); }}
              >
                Create another invite
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5" htmlFor="fi-name">
                  Staff member's full name
                </label>
                <input
                  id="fi-name"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="e.g. Mrs. Grace Okafor"
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5" htmlFor="fi-email">
                  Staff member's email
                </label>
                <input
                  id="fi-email"
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="bursar@school.edu.ng"
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              <Button className="w-full" onClick={handleCreateInvite} disabled={inviteBusy}>
                {inviteBusy ? "Creating invite…" : "Create invite link"}
              </Button>
            </div>
          )}
          <DataToggleNote>
            Finance staff can record payments and issue receipts, but cannot change fee structures.
          </DataToggleNote>
        </SectionCard>

        <SectionCard title="How it works" description="The finance staff invite lifecycle.">
          <ol className="space-y-3 text-sm text-muted-foreground">
            <li className="flex gap-2">
              <span className="rounded-full bg-gold-soft px-2 py-0.5 text-xs font-medium text-gold-foreground">1</span>
              Copy the invite link and send it to your bursary officer.
            </li>
            <li className="flex gap-2">
              <span className="rounded-full bg-gold-soft px-2 py-0.5 text-xs font-medium text-gold-foreground">2</span>
              They set a password and their account is created with the Finance Staff role.
            </li>
            <li className="flex gap-2">
              <span className="rounded-full bg-gold-soft px-2 py-0.5 text-xs font-medium text-gold-foreground">3</span>
              They appear below and can access the Finance dashboard.
            </li>
          </ol>
        </SectionCard>
      </div>

      <div className="mt-6">
        <SectionCard title="Active finance staff">
          {loading ? (
            <div className="py-6 text-sm text-muted-foreground">Loading…</div>
          ) : !staff || staff.length === 0 ? (
            <EmptyState icon={Wallet} title="No finance staff yet" description="Approved finance staff will be listed here." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Phone</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {staff.map((s) => (
                  <TableRow key={s.userId}>
                    <TableCell className="font-medium">{s.fullName ?? "—"}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {s.email ? (
                        <span className="inline-flex items-center gap-1">
                          <Mail className="size-3" /> {s.email}
                        </span>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{s.phone ?? "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
