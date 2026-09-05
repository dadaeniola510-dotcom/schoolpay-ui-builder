import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Loader2, Users } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, Pill } from "@/components/dashboard/primitives";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuth } from "@/lib/auth-context";
import { titleCaseName } from "@/lib/dashboard-utils";
import { useSchool, useSchoolStaff } from "@/lib/supabase-data";

export const Route = createFileRoute("/dashboard/owner/staff")({
  component: OwnerStaff,
  head: () => ({
    meta: [
      { title: "Staff — SchoolPay Lite Owner" },
      { name: "description", content: "View-only list of your school's staff on SchoolPay Lite." },
      { property: "og:title", content: "Staff — SchoolPay Lite Owner" },
      { property: "og:description", content: "View-only list of your school's staff on SchoolPay Lite." },
    ],
  }),
});

const ROLE_LABEL: Record<string, string> = {
  principal: "Principal",
  teacher: "Teacher",
  finance: "Finance Staff",
  owner: "Owner",
  admin: "Admin",
  super_admin: "Super Admin",
};

const ROLES = ["All", "Principal", "Teacher", "Finance Staff", "Owner"] as const;

function OwnerStaff() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: school } = useSchool(schoolId);
  const { data: staff, loading } = useSchoolStaff(schoolId);

  const [query, setQuery] = useState("");
  const [role, setRole] = useState<(typeof ROLES)[number]>("All");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (staff ?? []).filter((s) => {
      const label = ROLE_LABEL[s.role] ?? s.role;
      if (role !== "All" && label !== role) return false;
      if (q && !(s.fullName ?? "").toLowerCase().includes(q) && !(s.email ?? "").toLowerCase().includes(q))
        return false;
      return true;
    });
  }, [staff, query, role]);

  return (
    <div>
      <PageHeader
        title="Staff"
        description={`Everyone with a ${school?.name ?? "your school"} account. View-only — staffing changes are made by the Principal.`}
      />

      {loading ? (
        <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading staff…
        </div>
      ) : !staff || staff.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No staff accounts yet"
          description="Once your Principal starts adding teachers and finance staff, they'll appear here with their roles and status."
        />
      ) : (
        <SectionCard
          title={`${filtered.length} of ${staff.length} staff`}
          actions={
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name or email…"
              className="w-56"
            />
          }
        >
          <div className="mb-4 flex flex-wrap gap-1.5">
            {ROLES.map((r) => (
              <button
                key={r}
                onClick={() => setRole(r)}
                className={
                  role === r
                    ? "rounded-full bg-navy px-3 py-1 text-xs font-medium text-navy-foreground"
                    : "rounded-full border border-hairline bg-card px-3 py-1 text-xs text-muted-foreground hover:bg-secondary"
                }
              >
                {r}
              </button>
            ))}
          </div>
          <div className="-mx-5 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-hairline">
                  <TableHead>Name</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((s) => (
                  <TableRow key={s.userId} className="border-hairline">
                    <TableCell className="font-medium">{s.fullName ? titleCaseName(s.fullName) : "—"}</TableCell>
                    <TableCell>{ROLE_LABEL[s.role] ?? s.role}</TableCell>
                    <TableCell className="text-muted-foreground">{s.email ?? "—"}</TableCell>
                    <TableCell>
                      <Pill tone="emerald">Active</Pill>
                    </TableCell>
                  </TableRow>
                ))}
                {filtered.length === 0 ? (
                  <TableRow className="border-hairline">
                    <TableCell colSpan={4} className="py-10 text-center text-sm text-muted-foreground">
                      No staff match your search.
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </div>
        </SectionCard>
      )}
    </div>
  );
}
