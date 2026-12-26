import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { FileBarChart, Search, Download, Printer } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { StatCard, SectionCard, EmptyState, Pill, Money } from "@/components/dashboard/primitives";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/lib/auth-context";
import { useSchoolPupils, useClasses, useInvoices, type PupilRow, type InvoiceRow } from "@/lib/supabase-data";
import { koboToNaira, outstanding } from "@/lib/dashboard-utils";
import { downloadCsv, printTable } from "@/lib/export-utils";

export const Route = createFileRoute("/finance/reports")({
  head: () => ({
    meta: [
      { title: "Payment Reports · SchoolPay Lite" },
      { name: "description", content: "Term collections, outstanding balances, and pupil payment status." },
      { property: "og:title", content: "Payment Reports · SchoolPay Lite" },
      { property: "og:description", content: "Term collections, outstanding balances, and pupil payment status." },
    ],
  }),
  component: FinanceReports,
});

function pupilName(p: PupilRow): string {
  return [p.first_name, p.last_name].filter(Boolean).join(" ") || "—";
}

function FinanceReports() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: pupils, loading } = useSchoolPupils(schoolId);
  const { data: classes } = useClasses(schoolId);
  const { data: invoices } = useInvoices(schoolId);

  const [classFilter, setClassFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [query, setQuery] = useState("");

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
      const owed = outstanding(feeTotal, paid);
      const status = paid >= feeTotal && feeTotal > 0 ? "Paid" : paid > 0 ? "Part-paid" : "Owing";
      const className = p.class_id ? (classNameById.get(p.class_id) ?? "—") : "—";
      return { pupil: p, feeTotal, paid, owed, status, className };
    });
  }, [pupilList, invoiceByPupil, classNameById]);

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (classFilter !== "all" && r.className !== classFilter) return false;
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (query.trim() && !pupilName(r.pupil).toLowerCase().includes(query.trim().toLowerCase())) return false;
      return true;
    });
  }, [rows, classFilter, statusFilter, query]);

  const tableHeaders = ["Pupil", "Student ID", "Class", "Fee total (NGN)", "Paid (NGN)", "Outstanding (NGN)", "Status"];
  const tableRows = filtered.map((r) => [pupilName(r.pupil), r.pupil.admission_no ?? "", r.className, r.feeTotal, r.paid, r.owed, r.status]);
  const stamp = new Date().toISOString().slice(0, 10);
  function exportCsv() {
    if (tableRows.length === 0) return toast.error("Nothing to export with the current filters.");
    downloadCsv(`payment-report-${stamp}`, tableHeaders, tableRows);
    toast.success(`Exported ${tableRows.length} pupils`);
  }
  function printReport() {
    if (tableRows.length === 0) return toast.error("Nothing to print with the current filters.");
    printTable({
      title: "Payment report",
      subtitle: `${new Date().toLocaleDateString("en-NG", { dateStyle: "long" })} · Collected ₦${collected.toLocaleString("en-NG")} · Outstanding ₦${outstandingTotal.toLocaleString("en-NG")}`,
      headers: tableHeaders,
      rows: tableRows.map((r) => [r[0], r[1], r[2], `₦${Number(r[3]).toLocaleString("en-NG")}`, `₦${Number(r[4]).toLocaleString("en-NG")}`, `₦${Number(r[5]).toLocaleString("en-NG")}`, r[6]]),
      rightAlign: [3, 4, 5],
    });
  }

  const collected = rows.reduce((s, r) => s + r.paid, 0);
  const outstandingTotal = rows.reduce((s, r) => s + r.owed, 0);
  const fullyPaid = rows.filter((r) => r.status === "Paid").length;
  const owing = rows.filter((r) => r.owed > 0).length;

  const chartData = classList.map((c) => ({
    className: c.name.replace("Primary ", "P").replace("JSS", "J").replace("SS", "S"),
    collected: rows.filter((r) => r.className === c.name).reduce((s, r) => s + r.paid, 0),
  })).filter((d) => d.collected > 0);

  return (
    <div>
      <PageHeader
        title="Payment Reports"
        description="Collections and outstanding balances for this term."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={exportCsv}><Download /> Export CSV</Button>
            <Button variant="outline" size="sm" onClick={printReport}><Printer /> Print</Button>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Collected this term" value={<Money value={collected} />} tone="emerald" />
        <StatCard label="Outstanding" value={<Money value={outstandingTotal} />} tone="gold" />
        <StatCard label="Pupils fully paid" value={fullyPaid} tone="navy" />
        <StatCard label="Pupils still owing" value={owing} tone="navy" hint="Including part-paid" />
      </div>

      <div className="mt-6">
        <SectionCard title="Collections by class">
          {loading ? (
            <p className="py-6 text-sm text-muted-foreground">Loading…</p>
          ) : chartData.length === 0 ? (
            <EmptyState icon={FileBarChart} title="No data to chart" description="Collections will appear here once payments are recorded." />
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="className" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis fontSize={12} tickLine={false} axisLine={false} tickFormatter={(v) => `₦${(v / 1000).toFixed(0)}k`} />
                  <Tooltip formatter={(v: number) => [`₦${v.toLocaleString("en-NG")}`, "Collected"]} />
                  <Bar dataKey="collected" fill="var(--gold)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>
      </div>

      <div className="mt-6">
        <SectionCard
          title="Pupil payment status"
          description="Filter by class, status, or search by name."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Select value={classFilter} onValueChange={setClassFilter}>
                <SelectTrigger className="w-[140px]"><SelectValue placeholder="Class" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All classes</SelectItem>
                  {classList.map((c) => (<SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>))}
                </SelectContent>
              </Select>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[140px]"><SelectValue placeholder="Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="Paid">Paid</SelectItem>
                  <SelectItem value="Part-paid">Part-paid</SelectItem>
                  <SelectItem value="Owing">Owing</SelectItem>
                </SelectContent>
              </Select>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name" className="w-[160px] pl-8" />
              </div>
            </div>
          }
        >
          {loading ? (
            <p className="py-6 text-sm text-muted-foreground">Loading…</p>
          ) : filtered.length === 0 ? (
            <EmptyState icon={Search} title="No pupils match your filters" description="Try a different class, status, or search term." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-hairline text-left text-xs uppercase tracking-[0.08em] text-muted-foreground">
                    <th className="py-2 pr-4">Pupil</th>
                    <th className="py-2 pr-4">Student ID</th>
                    <th className="py-2 pr-4">Class</th>
                    <th className="py-2 pr-4 text-right">Fee total</th>
                    <th className="py-2 pr-4 text-right">Paid</th>
                    <th className="py-2 pr-4 text-right">Outstanding</th>
                    <th className="py-2 pr-4">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => (
                    <tr key={r.pupil.id} className="border-b border-hairline last:border-0">
                      <td className="py-2.5 pr-4">{pupilName(r.pupil)}</td>
                      <td className="numeric py-2.5 pr-4">{r.pupil.admission_no ?? "—"}</td>
                      <td className="py-2.5 pr-4">{r.className}</td>
                      <td className="py-2.5 pr-4 text-right"><Money value={r.feeTotal} /></td>
                      <td className="py-2.5 pr-4 text-right"><Money value={r.paid} /></td>
                      <td className="py-2.5 pr-4 text-right"><Money value={r.owed} /></td>
                      <td className="py-2.5 pr-4">
                        <Pill tone={r.status === "Paid" ? "emerald" : r.status === "Part-paid" ? "gold" : "danger"}>{r.status}</Pill>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
