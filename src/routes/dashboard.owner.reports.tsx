import { createFileRoute } from "@tanstack/react-router";
import { Download, FileBarChart } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { useSchool, useSchoolPayments, useSchoolPupils, useClasses, useInvoices, useCampuses } from "@/lib/supabase-data";
import { koboToNaira, isSchoolFeePayment } from "@/lib/dashboard-utils";
import { CampusSwitcher, filterByCampus, type CampusSelection } from "@/components/owner/CampusSwitcher";
import { useState } from "react";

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
  const { data: campuses } = useCampuses(schoolId);
  const [campusSel, setCampusSel] = useState<CampusSelection>("all");

  // ── Campus filtering ──────────────────────────────────────────────
  // Classes have a direct campus_id column.
  const campusClasses = filterByCampus(classes ?? [], campusSel);

  // Pupils have a direct campus_id column.
  const campusPupils = filterByCampus(pupils ?? [], campusSel);
  const campusPupilIds = new Set(campusPupils.map((p) => p.id));

  // Payments scope via pupil → campus_id.  Subscription payments (no
  // pupil_id) are excluded from campus-specific views.
  const pupilCampusMap = new Map<string, string>();
  for (const p of pupils ?? []) {
    if (p.campus_id) pupilCampusMap.set(p.id, p.campus_id);
  }
  const campusPayments = (payments ?? []).filter(isSchoolFeePayment).filter((p) => {
    if (campusSel === "all") return true;
    if (!p.pupil_id) return false;
    return pupilCampusMap.get(p.pupil_id) === campusSel;
  });

  // Invoices scope via pupil → campus_id.
  const campusInvoices = (invoices ?? []).filter((i) => {
    if (campusSel === "all") return true;
    if (!i.pupil_id) return false;
    return pupilCampusMap.get(i.pupil_id) === campusSel;
  });

  // ── Reports ──────────────────────────────────────────────────────
  // Revenue by month from campus-filtered payments
  const collectionByMonth = campusPayments
    .filter((p) => p.status === "success" && p.paid_at)
    .reduce<Record<string, number>>((acc, p) => {
      const month = new Date(p.paid_at!).toLocaleDateString("en-GB", { month: "short" });
      acc[month] = (acc[month] ?? 0) + koboToNaira(p.amount_kobo);
      return acc;
    }, {});
  const chartData = Object.entries(collectionByMonth).map(([month, collected]) => ({ month, collected }));

  // Collection by class — uses campus-filtered classes + pupils + invoices
  const classNameById = new Map(campusClasses.map((c) => [c.id, c.name]));
  const collectionByClass = campusClasses.map((c) => {
    const classInvoices = campusInvoices.filter(
      (i) => i.pupil_id && campusPupils.some((p) => p.id === i.pupil_id && p.class_id === c.id),
    );
    const collected = classInvoices.reduce((s, i) => s + koboToNaira(i.paid_kobo), 0);
    const expected = classInvoices.reduce((s, i) => s + koboToNaira(i.total_kobo), 0);
    const classPupils = campusPupils.filter((p) => p.class_id === c.id).length;
    return { className: c.name, pupils: classPupils, collected, expected };
  }).filter((c) => c.expected > 0 || c.collected > 0);

  // Totals are computed from the COMBINED numerator and denominator — never
  // by averaging campus percentages.
  const totalExpected = collectionByClass.reduce((s, c) => s + c.expected, 0);
  const totalCollected = collectionByClass.reduce((s, c) => s + c.collected, 0);

  function downloadCsv() {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const pupilName = new Map((pupils ?? []).map((p: any) => [p.id, [p.first_name, p.last_name].filter(Boolean).join(" ")]));
    const lines: string[] = [];
    lines.push("COLLECTION BY CLASS");
    lines.push(["Class", "Pupils", "Collected (NGN)", "Expected (NGN)", "Outstanding (NGN)"].map(esc).join(","));
    for (const c of collectionByClass) {
      lines.push([c.className, c.pupils, c.collected, c.expected, Math.max(0, c.expected - c.collected)].map(esc).join(","));
    }
    lines.push("");
    lines.push("PAYMENTS");
    lines.push(["Date", "Pupil", "Amount (NGN)", "Channel", "Reference", "Status"].map(esc).join(","));
    for (const p of campusPayments) {
      lines.push(
        [
          p.paid_at ? new Date(p.paid_at).toLocaleDateString("en-GB") : "",
          p.pupil_id ? pupilName.get(p.pupil_id) ?? "" : "School licence / add-on",
          koboToNaira(p.amount_kobo),
          p.channel ?? "",
          p.reference ?? "",
          p.status,
        ].map(esc).join(","),
      );
    }
    const blob = new Blob(["\ufeff" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `fee-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const campusLabel = campusSel === "all" ? "All Campuses" : campuses?.find((c) => c.id === campusSel)?.name ?? "Campus";

  return (
    <div>
      <PageHeader
        title="Reports"
        description={`Fee collection for ${school?.name ?? "your school"} — ${campusLabel}.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {campuses && campuses.length >= 2 ? (
              <CampusSwitcher campuses={campuses} selected={campusSel} onSelect={setCampusSel} />
            ) : null}
            <Button variant="outline" size="sm" onClick={downloadCsv} disabled={loading || campusPayments.length === 0}>
              <Download className="mr-1.5 size-4" /> Download CSV
            </Button>
          </div>
        }
      />

      {loading ? (
        <p className="py-8 text-sm text-muted-foreground">Loading report data…</p>
      ) : campusPayments.length === 0 && campusInvoices.length === 0 ? (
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
