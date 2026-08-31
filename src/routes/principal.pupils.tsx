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
                      <TableCell>{r.className}</TableCell>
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
