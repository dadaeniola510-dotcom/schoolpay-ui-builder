import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Eye, Users } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, Pill } from "@/components/dashboard/primitives";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { STAFF, OWNER } from "@/lib/mock/owner";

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

const ROLES = ["All", "Principal", "Teacher", "Finance Staff", "Admin Officer"] as const;

function OwnerStaff() {
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<(typeof ROLES)[number]>("All");
  const [empty, setEmpty] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return STAFF.filter((s) => {
      if (role !== "All" && s.role !== role) return false;
      if (q && !s.name.toLowerCase().includes(q) && !(s.subject ?? "").toLowerCase().includes(q)) return false;
      return true;
    });
  }, [query, role]);

  return (
    <div>
      <PageHeader
        title="Staff"
        description={`Everyone with a ${OWNER.schoolShort} account. View-only — staffing changes are made by the Principal.`}
        actions={
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <Switch checked={empty} onCheckedChange={setEmpty} />
            Preview empty state
          </label>
        }
      />

      {empty ? (
        <EmptyState
          icon={Users}
          title="No staff accounts yet"
          description="Once your Principal starts adding teachers and finance staff, they'll appear here with their roles and status."
          actionLabel="Show staff list"
          onAction={() => setEmpty(false)}
        />
      ) : (
        <SectionCard
          title={`${filtered.length} of ${STAFF.length} staff`}
          actions={
            <div className="flex items-center gap-2">
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name or subject…"
                className="w-56"
              />
              <Pill tone="navy">
                <Eye className="size-3" /> View only
              </Pill>
            </div>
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
                  <TableHead>Subject</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((s) => (
                  <TableRow key={s.id} className="border-hairline">
                    <TableCell className="font-medium">{s.name}</TableCell>
                    <TableCell>{s.role}</TableCell>
                    <TableCell className="text-muted-foreground">{s.subject ?? "—"}</TableCell>
                    <TableCell className="text-muted-foreground">{s.joined}</TableCell>
                    <TableCell>
                      <Pill tone={s.status === "Active" ? "emerald" : "danger"}>{s.status}</Pill>
                    </TableCell>
                  </TableRow>
                ))}
                {filtered.length === 0 ? (
                  <TableRow className="border-hairline">
                    <TableCell colSpan={5} className="py-10 text-center text-sm text-muted-foreground">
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
