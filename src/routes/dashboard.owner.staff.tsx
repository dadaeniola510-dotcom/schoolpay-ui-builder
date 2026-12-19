import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Loader2, Users, UserPlus, Wallet } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, Pill } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { useCampuses, useSchool, useSchoolStaff } from "@/lib/supabase-data";
import { assignCampusToStaffServer } from "@/lib/campus.server";
import { createFinanceStaffServer } from "@/lib/staff.server";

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
  const { data: staff, loading, reload: reloadStaff } = useSchoolStaff(schoolId);
  const { data: campuses } = useCampuses(schoolId);

  const [assigningId, setAssigningId] = useState<string | null>(null);

  async function handleCampusChange(userId: string, campusId: string) {
    if (!schoolId) return;
    setAssigningId(userId);
    const r = await assignCampusToStaffServer({
      data: { schoolId, userId, campusId: campusId || null },
    });
    setAssigningId(null);
    if (!r.ok) { toast.error(r.error); return; }
    toast.success("Campus assignment updated");
    reloadStaff();
  }

  const [query, setQuery] = useState("");
  const [role, setRole] = useState<(typeof ROLES)[number]>("All");

  // Finance staff creation form
  const [showForm, setShowForm] = useState(false);
  const [finName, setFinName] = useState("");
  const [finEmail, setFinEmail] = useState("");
  const [finPassword, setFinPassword] = useState("");
  const [creating, setCreating] = useState(false);

  async function createFinanceStaff() {
    if (!schoolId) return;
    if (!finName.trim()) { toast.error("Enter the staff member's full name."); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(finEmail.trim())) { toast.error("Enter a valid email."); return; }
    if (finPassword.length < 8) { toast.error("Password must be at least 8 characters."); return; }
    setCreating(true);
    const r = await createFinanceStaffServer({
      data: { fullName: finName.trim(), email: finEmail.trim(), password: finPassword, schoolId },
    });
    setCreating(false);
    if (!r.ok) { toast.error(r.error); return; }
    toast.success("Finance staff account created", { description: `${finName.trim()} can now sign in.` });
    setFinName(""); setFinEmail(""); setFinPassword(""); setShowForm(false);
    // Refresh staff list
    window.location.reload();
  }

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
        description={`Everyone with a ${school?.name ?? "your school"} account.`}
      />

      <SectionCard
        title="Finance staff"
        description="Create a bursary officer account. They can record payments and issue receipts."
        className="mb-6"
      >
        {!showForm ? (
          <Button onClick={() => setShowForm(true)}>
            <UserPlus className="size-4" /> Add Finance Staff
          </Button>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="fin-name">Full name</Label>
                <Input id="fin-name" value={finName} onChange={(e) => setFinName(e.target.value)} placeholder="e.g. Bola Adeyemi" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fin-email">Email</Label>
                <Input id="fin-email" type="email" value={finEmail} onChange={(e) => setFinEmail(e.target.value)} placeholder="name@school.edu.ng" />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="fin-password">Temporary password</Label>
                <Input id="fin-password" type="text" value={finPassword} onChange={(e) => setFinPassword(e.target.value)} placeholder="At least 8 characters — the staff member can change it later" />
              </div>
            </div>
            <div className="flex gap-2">
              <Button onClick={createFinanceStaff} disabled={creating}>
                {creating ? <Loader2 className="size-4 animate-spin" /> : null}
                {creating ? "Creating…" : "Create account"}
              </Button>
              <Button variant="outline" onClick={() => { setShowForm(false); setFinName(""); setFinEmail(""); setFinPassword(""); }}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </SectionCard>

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
              className="w-full sm:w-56"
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
          <div className="space-y-2 md:hidden">
            {filtered.map((s) => (
              <div key={s.userId} className="rounded-xl border border-hairline bg-background p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{s.fullName ? titleCaseName(s.fullName) : "—"}</p>
                    <p className="truncate text-xs text-muted-foreground">{s.email ?? "—"}</p>
                  </div>
                  <Pill tone="emerald">{ROLE_LABEL[s.role] ?? s.role}</Pill>
                </div>
              </div>
            ))}
            {filtered.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">No staff match your search.</p> : null}
          </div>
          <div className="-mx-5 hidden overflow-x-auto md:block">
            <Table>
              <TableHeader>
                <TableRow className="border-hairline">
                  <TableHead>Name</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Campus</TableHead>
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
                      {s.role === "owner" ? (
                        <span className="text-xs text-muted-foreground">School-wide</span>
                      ) : (
                        <select
                          value={s.campusId ?? ""}
                          onChange={(e) => handleCampusChange(s.userId, e.target.value)}
                          disabled={assigningId === s.userId}
                          className="rounded-md border border-hairline bg-card px-2 py-1 text-sm text-foreground outline-none focus:ring-2 focus:ring-brass-gold/40 disabled:opacity-50"
                        >
                          <option value="">All Campuses</option>
                          {campuses?.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({c.campus_code})
                            </option>
                          ))}
                        </select>
                      )}
                    </TableCell>
                    <TableCell>
                      <Pill tone="emerald">Active</Pill>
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
