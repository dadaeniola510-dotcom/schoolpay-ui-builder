import { createFileRoute } from "@tanstack/react-router";
import { FileBarChart } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, Money } from "@/components/dashboard/primitives";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuth } from "@/lib/auth-context";
import { useSchool, useSchoolPayments, useSchoolPupils, useClasses, useInvoices } from "@/lib/supabase-data";
import { koboToNaira } from "@/lib/dashboard-utils";

export const Route = createFileRoute("/dashboard/owner/reports")({
  component: OwnerReports,
  head: () => ({
    meta: [
      { title: "Reports — SchoolPay Lite Owner" },
      { name: "description", content: "Fee collection reports by class and month for your school." },
      { property: "og:title", content: "Reports — SchoolPay Lite Owner" },
      { property: "og:description", content: "Fee collection reports by class and month for your school." },
    ],
  }),
});

function OwnerReports() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: school } = useSchool(schoolId);
  const { data: payments, loading } = useSchoolPayments(schoolId);
  const { data: pupils } = useSchoolPupils(schoolId);
  const { data: classes } = useClasses(schoolId);
  const { data: invoices } = useInvoices(schoolId);

  const paymentList = payments ?? [];
  const pupilList = pupils ?? [];
  const classList = classes ?? [];
  const invoiceList = invoices ?? [];

  // Revenue by month from payments
  const collectionByMonth = paymentList
    .filter((p) => p.status === "success" && p.paid_at)
    .reduce<Record<string, number>>((acc, p) => {
      const month = new Date(p.paid_at!).toLocaleDateString("en-GB", { month: "short" });
      acc[month] = (acc[month] ?? 0) + koboToNaira(p.amount_kobo);
      return acc;
    }, {});
  const chartData = Object.entries(collectionByMonth).map(([month, collected]) => ({ month, collected }));

  // Collection by class from invoices
  const classNameById = new Map(classList.map((c) => [c.id, c.name]));
  const collectionByClass = classList.map((c) => {
    const classInvoices = invoiceList.filter((i) => i.pupil_id && pupilList.some((p) => p.id === i.pupil_id && p.class_id === c.id));
    const collected = classInvoices.reduce((s, i) => s + koboToNaira(i.paid_kobo), 0);
    const expected = classInvoices.reduce((s, i) => s + koboToNaira(i.total_kobo), 0);
    const classPupils = pupilList.filter((p) => p.class_id === c.id).length;
    return { className: c.name, pupils: classPupils, collected, expected };
  }).filter((c) => c.expected > 0 || c.collected > 0);

  const totalExpected = collectionByClass.reduce((s, c) => s + c.expected, 0);
  const totalCollected = collectionByClass.reduce((s, c) => s + c.collected, 0);

  return (
    <div>
      <PageHeader
        title="Reports"
        description={`Fee collection for ${school?.name ?? "your school"}. Read-only financial visibility.`}
      />

      {loading ? (
        <p className="py-8 text-sm text-muted-foreground">Loading report data…</p>
      ) : paymentList.length === 0 && invoiceList.length === 0 ? (
        <EmptyState
          icon={FileBarChart}
          title="No report data yet"
          description="Reports appear once finance staff start recording payments for the current term."
        />
      ) : (
        <div className="space-y-6">
          {chartData.length > 0 ? (
            <SectionCard title="Collections by month" description="Payments recorded over recent months.">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                    <defs>
                      <linearGradient id="owner-fill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--emerald)" stopOpacity={0.35} />
                        <stop offset="100%" stopColor="var(--emerald)" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="month" tickLine={false} axisLine={false} className="numeric text-xs" />
                    <YAxis tickLine={false} axisLine={false} tickFormatter={(v) => `₦${(v / 1000000).toFixed(1)}m`} className="numeric text-xs" width={60} />
                    <Tooltip formatter={(v: number) => [`₦${v.toLocaleString("en-NG")}`, "Collected"]} contentStyle={{ borderRadius: 12, borderColor: "var(--border)", fontSize: 12 }} />
                    <Area type="monotone" dataKey="collected" stroke="var(--emerald)" strokeWidth={2} fill="url(#owner-fill)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>
          ) : null}

          {collectionByClass.length > 0 ? (
            <SectionCard
              title="Collection by class"
              description={totalExpected > 0 ? `${((totalCollected / totalExpected) * 100).toFixed(0)}% of expected fees collected this term.` : ""}
            >
              <div className="-mx-5 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-hairline">
                      <TableHead>Class</TableHead>
                      <TableHead className="text-right">Pupils</TableHead>
                      <TableHead className="text-right">Collected</TableHead>
                      <TableHead className="text-right">Expected</TableHead>
                      <TableHead className="w-48">Progress</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {collectionByClass.map((c) => {
                      const pct = c.expected > 0 ? Math.round((c.collected / c.expected) * 100) : 0;
                      return (
                        <TableRow key={c.className} className="border-hairline">
                          <TableCell className="font-medium">{c.className}</TableCell>
                          <TableCell className="numeric text-right">{c.pupils}</TableCell>
                          <TableCell className="text-right"><Money value={c.collected} /></TableCell>
                          <TableCell className="text-right text-muted-foreground"><Money value={c.expected} /></TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <Progress value={pct} className="h-2 flex-1" />
                              <span className="numeric w-9 text-right text-xs text-muted-foreground">{pct}%</span>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                    <TableRow className="border-hairline font-medium">
                      <TableCell>Total</TableCell>
                      <TableCell className="numeric text-right">{collectionByClass.reduce((s, c) => s + c.pupils, 0)}</TableCell>
                      <TableCell className="text-right"><Money value={totalCollected} /></TableCell>
                      <TableCell className="text-right"><Money value={totalExpected} /></TableCell>
                      <TableCell />
                    </TableRow>
                  </TableBody>
                </Table>
              </div>
            </SectionCard>
          ) : null}
        </div>
      )}
    </div>
  );
}
