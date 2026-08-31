import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { Copy, RefreshCw, Check, Wallet, Mail } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, DataToggleNote } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuth } from "@/lib/auth-context";
import { generateInviteCode, inviteLinkFor, useSchoolStaff } from "@/lib/supabase-data";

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

  const [inviteCode, setInviteCode] = useState(() => generateInviteCode("finance_staff"));
  const link = schoolId ? inviteLinkFor(inviteCode, schoolId) : "";

  function regenerate() {
    setInviteCode(generateInviteCode("finance_staff"));
    toast.success("New invite code generated");
  }

  function copyCode() {
    navigator.clipboard?.writeText(link || inviteCode).catch(() => {});
    toast.success("Invite link copied");
  }

  return (
    <div>
      <PageHeader title="Finance Staff" description="Manage the bursary team who record payments on your behalf." />

      <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
        <SectionCard
          title="Finance staff invite"
          description="Share this link so bursary staff can create an account."
        >
          <div className="flex items-center gap-2">
            <div className="numeric flex-1 truncate rounded-lg border border-hairline bg-secondary/40 px-3 py-2.5 text-base font-medium tracking-wider">
              {inviteCode}
            </div>
            <Button variant="outline" size="icon" onClick={copyCode} aria-label="Copy link">
              <Copy className="size-4" />
            </Button>
            <Button variant="outline" size="icon" onClick={regenerate} aria-label="Regenerate code">
              <RefreshCw className="size-4" />
            </Button>
          </div>
          {link ? <p className="mt-2 break-all text-xs text-muted-foreground">{link}</p> : null}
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
