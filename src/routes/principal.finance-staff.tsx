import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { Copy, RefreshCw, Check, X, ShieldOff, Wallet } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, DataToggleNote } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ACTIVE_FINANCE_STAFF, PENDING_FINANCE_STAFF, type FinanceStaff, type PendingTeacher } from "@/lib/mock/principal";

export const Route = createFileRoute("/principal/finance-staff")({
  head: () => ({
    meta: [
      { title: "Finance Staff — SchoolPay Lite" },
      { name: "description", content: "Invite, approve and manage finance staff accounts." },
      { property: "og:title", content: "Finance Staff — SchoolPay Lite" },
      { property: "og:description", content: "Invite, approve and manage finance staff accounts." },
    ],
  }),
  component: FinanceStaffPage,
});

function FinanceStaffPage() {
  const [inviteCode, setInviteCode] = useState("FIN-7Q2M-91RT");
  const [pending, setPending] = useState<PendingTeacher[]>(PENDING_FINANCE_STAFF);
  const [staff, setStaff] = useState<FinanceStaff[]>(ACTIVE_FINANCE_STAFF);
  const [hasData, setHasData] = useState(true);

  function regenerate() {
    setInviteCode(
      `FIN-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.random()
        .toString(36)
        .slice(2, 6)
        .toUpperCase()}`,
    );
    toast.success("New invite code generated");
  }

  function copyCode() {
    navigator.clipboard?.writeText(inviteCode).catch(() => {});
    toast.success("Invite code copied");
  }

  function approve(t: PendingTeacher) {
    setPending((p) => p.filter((x) => x.id !== t.id));
    setStaff((list) => [
      ...list,
      { id: t.id, name: t.name, email: t.email, staffId: `STF-${Math.floor(Math.random() * 9000 + 1000)}` },
    ]);
    toast.success(`${t.name} approved as finance staff`);
  }

  function decline(t: PendingTeacher) {
    setPending((p) => p.filter((x) => x.id !== t.id));
    toast("Request declined", { description: t.name });
  }

  function revoke(s: FinanceStaff) {
    setStaff((list) => list.filter((x) => x.id !== s.id));
    toast(`Access revoked for ${s.name}`);
  }

  return (
    <div>
      <PageHeader title="Finance Staff" description="Manage the bursary team who record payments on your behalf." />
      <div className="mb-6">
        <Button variant="outline" size="sm" onClick={() => setHasData((v) => !v)}>
          {hasData ? "Clear data (preview empty state)" : "Restore data"}
        </Button>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
        <SectionCard title="Finance staff invite code" description="Share this code so bursary staff can request access.">
          <div className="flex items-center gap-2">
            <div className="numeric flex-1 rounded-lg border border-hairline bg-secondary/40 px-3 py-2.5 text-base font-medium tracking-wider">
              {inviteCode}
            </div>
            <Button variant="outline" size="icon" onClick={copyCode} aria-label="Copy code">
              <Copy className="size-4" />
            </Button>
            <Button variant="outline" size="icon" onClick={regenerate} aria-label="Regenerate code">
              <RefreshCw className="size-4" />
            </Button>
          </div>
          <DataToggleNote>Finance staff can record payments and issue receipts, but cannot change fee structures.</DataToggleNote>
        </SectionCard>

        <SectionCard title="Pending approvals">
          {!hasData || pending.length === 0 ? (
            <EmptyState icon={Check} title="No pending requests" description="Sign-ups using your invite code will appear here." />
          ) : (
            <div className="space-y-2.5">
              {pending.map((t) => (
                <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-hairline px-3.5 py-3">
                  <div>
                    <div className="text-sm font-medium">{t.name}</div>
                    <div className="text-xs text-muted-foreground">{t.email} · requested {t.requestedAt}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="sm" onClick={() => approve(t)}>
                      <Check className="mr-1 size-3.5" /> Approve
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => decline(t)}>
                      <X className="mr-1 size-3.5" /> Decline
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      <div className="mt-6">
        <SectionCard title="Active finance staff">
          {!hasData || staff.length === 0 ? (
            <EmptyState icon={Wallet} title="No finance staff yet" description="Approved finance staff will be listed here." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Staff ID</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {staff.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">{s.name}</TableCell>
                    <TableCell className="text-muted-foreground">{s.email}</TableCell>
                    <TableCell className="numeric">{s.staffId}</TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="outline" onClick={() => revoke(s)}>
                        <ShieldOff className="mr-1 size-3.5" /> Revoke
                      </Button>
                    </TableCell>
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
