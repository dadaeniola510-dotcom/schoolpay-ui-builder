import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { FileBarChart, Search, Download, Printer } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import {
  StatCard,
  SectionCard,
  EmptyState,
  Pill,
  Money,
} from "@/components/dashboard/primitives";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  CLASSES,
  CURRENT_TERM,
  PUPILS,
  outstanding,
  statusOf,
  type PaymentStatus,
} from "@/lib/mock/finance";

export const Route = createFileRoute("/finance/reports")({
  head: () => ({
    meta: [
      { title: "Payment Reports · SchoolPay Lite" },
      { name: "description", content: "Term collections, outstanding balances, and pupil payment status." },
      { property: "og:title", content: "Payment Reports · SchoolPay Lite" },
      {
        property: "og:description",
        content: "Term collections, outstanding balances, and pupil payment status.",
      },
    ],
  }),
  component: FinanceReports,
});

const STATUS_TONE: Record<PaymentStatus, "emerald" | "gold" | "danger"> = {
  Paid: "emerald",
  "Part-paid": "gold",
  Owing: "danger",
};

function FinanceReports() {
  const [hasData, setHasData] = useState(true);
  const [classFilter, setClassFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [query, setQuery] = useState("");

  const rows = hasData ? PUPILS : [];

  const filtered = useMemo(() => {
    return rows.filter((p) => {
      if (classFilter !== "all" && p.className !== classFilter) return false;
      if (statusFilter !== "all" && statusOf(p) !== statusFilter) return false;
      if (query.trim() && !p.name.toLowerCase().includes(query.trim().toLowerCase())) return false;
      return true;
    });
  }, [rows, classFilter, statusFilter, query]);

  const collected = rows.reduce((s, p) => s + p.paid, 0);
  const outstandingTotal = rows.reduce((s, p) => s + outstanding(p), 0);
  const fullyPaid = rows.filter((p) => statusOf(p) === "Paid").length;
  const owing = rows.filter((p) => statusOf(p) === "Owing").length;

  const chartData = CLASSES.map((c) => ({
    className: c.replace("Primary ", "P").replace("JSS", "J").replace("SS", "S"),
    collected: rows.filter((p) => p.className === c).reduce((s, p) => s + p.paid, 0),
  })).filter((d) => d.collected > 0 || hasData);

  return (
    <div>
      <PageHeader
        title="Payment Reports"
        description={`Collections and outstanding balances for ${CURRENT_TERM}.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => toast("Export is coming with the data layer")}
            >
              <Download /> Export CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => toast("Export is coming with the data layer")}
            >
              <Printer /> Print
            </Button>
            <Button variant="outline" size="sm" onClick={() => setHasData((v) => !v)}>
              {hasData ? "Clear data" : "Restore data"}
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Collected this term" value={<Money value={collected} />} tone="emerald" />
        <StatCard label="Outstanding" value={<Money value={outstandingTotal} />} tone="gold" />
        <StatCard label="Pupils fully paid" value={fullyPaid} tone="navy" />
        <StatCard label="Pupils owing" value={owing} tone="navy" />
      </div>

      <div className="mt-6">
        <SectionCard title="Collections by class">
          {rows.length === 0 ? (
            <EmptyState icon={FileBarChart} title="No data to chart" description="Restore data to see collections by class." />
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="className" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => `₦${(v / 1000).toFixed(0)}k`}
                  />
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
                <SelectTrigger className="w-[140px]">
                  <SelectValue placeholder="Class" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All classes</SelectItem>
                  {CLASSES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[140px]">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="Paid">Paid</SelectItem>
                  <SelectItem value="Part-paid">Part-paid</SelectItem>
                  <SelectItem value="Owing">Owing</SelectItem>
                </SelectContent>
              </Select>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search name"
                  className="w-[160px] pl-8"
                />
              </div>
            </div>
          }
        >
          {rows.length === 0 ? (
            <EmptyState
              icon={FileBarChart}
              title="No payment records"
              description="Data has been cleared. Restore it to see the report."
              actionLabel="Restore data"
              onAction={() => setHasData(true)}
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No pupils match your filters"
              description="Try a different class, status, or search term."
            />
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
                    <th className="py-2 pr-4">Last payment</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((p) => (
                    <tr key={p.id} className="border-b border-hairline last:border-0">
                      <td className="py-2.5 pr-4">{p.name}</td>
                      <td className="numeric py-2.5 pr-4">{p.studentId}</td>
                      <td className="py-2.5 pr-4">{p.className}</td>
                      <td className="py-2.5 pr-4 text-right"><Money value={p.feeTotal} /></td>
                      <td className="py-2.5 pr-4 text-right"><Money value={p.paid} /></td>
                      <td className="py-2.5 pr-4 text-right"><Money value={outstanding(p)} /></td>
                      <td className="py-2.5 pr-4">
                        <Pill tone={STATUS_TONE[statusOf(p)]}>{statusOf(p)}</Pill>
                      </td>
                      <td className="numeric py-2.5 pr-4">{p.lastPaymentDate ?? "—"}</td>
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
