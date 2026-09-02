import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { GraduationCap, Search } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, Pill, Money, StatCard } from "@/components/dashboard/primitives";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuth } from "@/lib/auth-context";
import { useSchoolPupils, useClasses, useInvoices, type PupilRow, type InvoiceRow, type ClassRow } from "@/lib/supabase-data";
import { koboToNaira, outstanding } from "@/lib/dashboard-utils";
import { assignPupilClassServer, bulkAssignPupilClassServer } from "@/lib/pupil-management.server";
import { AlertCircle, UserPlus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Select as AssignSelect,
  SelectContent as AssignSelectContent,
  SelectItem as AssignSelectItem,
  SelectTrigger as AssignSelectTrigger,
  SelectValue as AssignSelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/principal/pupils")({
  head: () => ({
    meta: [
      { title: "Pupils & Payments — SchoolPay Lite" },
      { name: "description", content: "School-wide view of pupils, fees, and payment plan status." },
      { property: "og:title", content: "Pupils & Payments — SchoolPay Lite" },
      { property: "og:description", content: "School-wide view of pupils, fees, and payment plan status." },
    ],
  }),
  component: PupilsPage,
});

function pupilName(p: PupilRow): string {
  return [p.first_name, p.last_name].filter(Boolean).join(" ") || "—";
}

function planStatus(inv: InvoiceRow | undefined): string {
  if (!inv) return "No plan";
  const paid = koboToNaira(inv.paid_kobo);
  const total = koboToNaira(inv.total_kobo);
  if (paid >= total) return "Full payment";
  if (paid > 0) return "Instalments — on track";
  return "No plan";
}

const planTone: Record<string, "gold" | "emerald" | "slate" | "danger"> = {
  "Full payment": "emerald",
  "Instalments — on track": "gold",
  "Instalments — behind": "danger",
  "No plan": "slate",
};

function PupilsPage() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: pupils, loading } = useSchoolPupils(schoolId);
  const { data: classes } = useClasses(schoolId);
  const { data: invoices } = useInvoices(schoolId);

  const [query, setQuery] = useState("");
  const [classFilter, setClassFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [bulkClassId, setBulkClassId] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);

  const pupilList = pupils ?? [];
  const classList = classes ?? [];
  const invoiceList = invoices ?? [];

  const invoiceByPupil = useMemo(() => {
    const map = new Map<string, InvoiceRow>();
    invoiceList.forEach((i) => { if (i.pupil_id) map.set(i.pupil_id, i); });
    return map;
  }, [invoiceList]);

  const classNameById = useMemo(() => {
    const map = new Map<string, string>();
    classList.forEach((c) => map.set(c.id, c.name));
    return map;
  }, [classList]);

  const rows = useMemo(() => {
    return pupilList.map((p) => {
      const inv = invoiceByPupil.get(p.id);
      const feeTotal = inv ? koboToNaira(inv.total_kobo) : 0;
      const paid = inv ? koboToNaira(inv.paid_kobo) : 0;
      const status = planStatus(inv);
      const className = p.class_id ? (classNameById.get(p.class_id) ?? "—") : "—";
      return { pupil: p, feeTotal, paid, outstanding: outstanding(feeTotal, paid), status, className };
    });
  }, [pupilList, invoiceByPupil, classNameById]);

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      const name = pupilName(r.pupil).toLowerCase();
      const matchesQuery = query.trim() === "" || name.includes(query.toLowerCase()) || (r.pupil.admission_no ?? "").toLowerCase().includes(query.toLowerCase());
      const matchesClass = classFilter === "All" || r.className === classFilter;
      const matchesStatus = statusFilter === "All" || r.status === statusFilter;
      return matchesQuery && matchesClass && matchesStatus;
    });
  }, [rows, query, classFilter, statusFilter]);

  const totalFee = rows.reduce((s, r) => s + r.feeTotal, 0);
  const totalPaid = rows.reduce((s, r) => s + r.paid, 0);
  const totalOutstanding = totalFee - totalPaid;

  // Pupils without a class
  const unassignedPupils = pupilList.filter((p) => !p.class_id);

  async function handleAssignClass(pupilId: string, classId: string | null) {
    if (!schoolId) return;
    setAssigningId(pupilId);
    const result = await assignPupilClassServer({
      data: { pupilId, classId, schoolId },
    });
    setAssigningId(null);
    if (!result.ok) {
      toast.error("Could not assign class", { description: result.error });
      return;
    }
    toast.success(classId ? "Pupil assigned to class" : "Pupil removed from class");
    // Reload by triggering a state change (the parent component re-fetches)
    window.location.reload();
  }

  async function handleBulkAssign() {
    if (!schoolId || !bulkClassId || unassignedPupils.length === 0) return;
    setBulkBusy(true);
    const result = await bulkAssignPupilClassServer({
      data: {
        pupilIds: unassignedPupils.map((p) => p.id),
        classId: bulkClassId,
        schoolId,
      },
    });
    setBulkBusy(false);
    if (!result.ok) {
      toast.error("Bulk assign failed", { description: result.error });
      return;
    }
    toast.success(`${result.updated} pupils assigned to class`);
    setBulkClassId("");
    window.location.reload();
  }

  return (
    <div>
      <PageHeader
        title="Pupils & Payments"
        description="School-wide roster of pupils, fee balances, and payment plan status."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total pupils" value={pupilList.length} className="stagger-1" />
        <StatCard label="Total fees" value={<Money value={totalFee} />} tone="navy" className="stagger-2" />
        <StatCard label="Collected" value={<Money value={totalPaid} />} tone="emerald" className="stagger-3" />
        <StatCard label="Outstanding" value={<Money value={totalOutstanding} />} tone="gold" className="stagger-4" />
      </div>

      {/* Unassigned Pupils Section */}
      {unassignedPupils.length > 0 ? (
        <div className="mt-6">
          <SectionCard
            title="Unassigned Pupils"
            description={`${unassignedPupils.length} pupil${unassignedPupils.length > 1 ? "s" : ""} without a class. Assign them to the correct class below.`}
          >
            {/* Bulk assign */}
            <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-gold-soft bg-gold-soft/20 p-4">
              <AlertCircle className="size-4 text-gold" />
              <span className="text-sm text-muted-foreground">Bulk assign all to:</span>
              <AssignSelect value={bulkClassId} onValueChange={setBulkClassId}>
                <AssignSelectTrigger className="w-[200px]">
                  <AssignSelectValue placeholder="Select class…" />
                </AssignSelectTrigger>
                <AssignSelectContent>
                  {classList.map((c) => (
                    <AssignSelectItem key={c.id} value={c.id}>{c.name}</AssignSelectItem>
                  ))}
                </AssignSelectContent>
              </AssignSelect>
              <Button
                onClick={handleBulkAssign}
                disabled={!bulkClassId || bulkBusy}
                size="sm"
              >
                <UserPlus className="mr-1.5 size-3.5" />
                {bulkBusy ? "Assigning…" : `Assign all ${unassignedPupils.length}`}
              </Button>
            </div>

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Pupil</TableHead>
                    <TableHead>Student ID</TableHead>
                    <TableHead>Assign to class</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {unassignedPupils.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium">{pupilName(p)}</TableCell>
                      <TableCell className="numeric text-muted-foreground">{p.admission_no ?? "—"}</TableCell>
                      <TableCell>
                        <AssignSelect
                          value=""
                          onValueChange={(v) => handleAssignClass(p.id, v)}
                          disabled={assigningId === p.id}
                        >
                          <AssignSelectTrigger className="w-[200px]">
                            <AssignSelectValue placeholder="Select class…" />
                          </AssignSelectTrigger>
                          <AssignSelectContent>
                            {classList.map((c) => (
                              <AssignSelectItem key={c.id} value={c.id}>{c.name}</AssignSelectItem>
                            ))}
                          </AssignSelectContent>
                        </AssignSelect>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </SectionCard>
        </div>
      ) : null}

      <div className="mt-6">
        <SectionCard title="Pupil roster" description="Search and filter across the school.">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by name or student ID"
                className="pl-9"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <Select value={classFilter} onValueChange={setClassFilter}>
              <SelectTrigger className="w-full sm:w-[160px]"><SelectValue placeholder="Class" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All classes</SelectItem>
                {classList.map((c) => (
                  <SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-[220px]"><SelectValue placeholder="Payment status" /></SelectTrigger>
              <SelectContent>
                {["All", "Full payment", "Instalments — on track", "No plan"].map((s) => (
                  <SelectItem key={s} value={s}>{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {loading ? (
            <p className="py-6 text-sm text-muted-foreground">Loading pupils…</p>
          ) : filtered.length === 0 ? (
            <EmptyState icon={Search} title="No matching pupils" description="Try adjusting your search or filters." />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Pupil</TableHead>
                    <TableHead>Student ID</TableHead>
                    <TableHead>Class</TableHead>
                    <TableHead className="text-right">Fee total</TableHead>
                    <TableHead className="text-right">Paid</TableHead>
                    <TableHead className="text-right">Outstanding</TableHead>
                    <TableHead>Payment plan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((r) => (
                    <TableRow key={r.pupil.id}>
                      <TableCell className="font-medium">{pupilName(r.pupil)}</TableCell>
                      <TableCell className="numeric text-muted-foreground">{r.pupil.admission_no ?? "—"}</TableCell>
                      <TableCell>
                        <AssignSelect
                          value={r.pupil.class_id ?? "none"}
                          onValueChange={(v) => handleAssignClass(r.pupil.id, v === "none" ? null : v)}
                          disabled={assigningId === r.pupil.id}
                        >
                          <AssignSelectTrigger className="w-[160px]">
                            <AssignSelectValue placeholder="—" />
                          </AssignSelectTrigger>
                          <AssignSelectContent>
                            <AssignSelectItem value="none">No class</AssignSelectItem>
                            {classList.map((c) => (
                              <AssignSelectItem key={c.id} value={c.id}>{c.name}</AssignSelectItem>
                            ))}
                          </AssignSelectContent>
                        </AssignSelect>
                      </TableCell>
                      <TableCell className="text-right"><Money value={r.feeTotal} /></TableCell>
                      <TableCell className="text-right"><Money value={r.paid} /></TableCell>
                      <TableCell className="text-right"><Money value={r.outstanding} /></TableCell>
                      <TableCell>
                        <Pill tone={planTone[r.status] ?? "slate"}>{r.status}</Pill>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
