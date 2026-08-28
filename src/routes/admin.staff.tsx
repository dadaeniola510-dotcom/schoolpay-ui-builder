import { createFileRoute } from "@tanstack/react-router";
import { Lock, Users } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/admin/staff")({
  component: AdminStaff,
  head: () => ({
    meta: [
      { title: "Manage Staff Accounts — SchoolPay Lite Admin" },
      { name: "description", content: "Super Admin only. Staff account management is out of scope for this pass." },
      { property: "og:title", content: "Manage Staff Accounts — SchoolPay Lite Admin" },
      { property: "og:description", content: "Super Admin only. Staff account management is out of scope for this pass." },
    ],
  }),
});

const mockRows = [
  { name: "Tolu Adigun", email: "tolu@schoolpaylite.ng", role: "Platform Admin" },
  { name: "Chidinma Eze", email: "chidinma@schoolpaylite.ng", role: "Platform Admin" },
  { name: "Bola Fashina", email: "bola@schoolpaylite.ng", role: "Support Admin" },
];

function AdminStaff() {
  return (
    <div>
      <PageHeader title="Manage Staff Accounts" description="Create and manage internal SchoolPay Lite admin accounts." />

      <SectionCard>
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-hairline bg-secondary/40 px-6 py-10 text-center">
          <div className="rounded-full bg-navy/10 p-3">
            <Lock className="size-5 text-navy" />
          </div>
          <h3 className="font-display text-[17px] font-semibold">Super Admin only</h3>
          <p className="max-w-md text-sm text-muted-foreground">
            Creating and managing platform staff accounts is restricted to Super Admins and is deliberately out of
            scope for this pass. It's a locked area, not a missing one — the full workflow will land in a later
            release.
          </p>
          <Button disabled className="mt-2">
            <Users className="mr-1.5 size-4" />
            Create admin account
          </Button>
        </div>
      </SectionCard>

      <div className="relative mt-4">
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-parchment/70 backdrop-blur-[2px]">
          <span className="rounded-full border border-hairline bg-card px-3 py-1 text-xs font-medium uppercase tracking-wider text-muted-foreground shadow-card">
            Preview only
          </span>
        </div>
        <SectionCard title="Staff accounts" className="opacity-50 blur-[1px]">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {mockRows.map((r) => (
                <TableRow key={r.email}>
                  <TableCell>{r.name}</TableCell>
                  <TableCell>{r.email}</TableCell>
                  <TableCell>{r.role}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </SectionCard>
      </div>
    </div>
  );
}
