import { createFileRoute } from "@tanstack/react-router";
import { Building2, Activity } from "lucide-react";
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
import { StatCard, SectionCard, EmptyState, Money } from "@/components/dashboard/primitives";
import { Progress } from "@/components/ui/progress";
import { useSchools, useAuditLog, useSchoolPayments } from "@/lib/supabase-data";
import { koboToNaira, formatDateTime } from "@/lib/dashboard-utils";

export const Route = createFileRoute("/admin/")({
  component: AdminIndex,
  head: () => ({
    meta: [
      { title: "Platform Dashboard — SchoolPay Lite Admin" },
      {
        name: "description",
        content: "Platform-wide totals, revenue trend and recent activity for SchoolPay Lite.",
      },
      { property: "og:title", content: "Platform Dashboard — SchoolPay Lite Admin" },
      {
        property: "og:description",
        content: "Platform-wide totals, revenue trend and recent activity for SchoolPay Lite.",
      },
    ],
  }),
});

function AdminIndex() {
  const { data: schools, loading: schoolsLoading } = useSchools();
  const { data: auditLog } = useAuditLog(10);
  const { data: payments } = useSchoolPayments(null);

  const schoolList = schools ?? [];
  const totalSchools = schoolList.length;
  const totalRevenue = (payments ?? [])
    .filter((p) => p.status === "success")
    .reduce((sum, p) => sum + koboToNaira(p.amount_kobo), 0);

  // Derive revenue by month from payments
  const revenueByMonth = (payments ?? [])
    .filter((p) => p.status === "success" && p.paid_at)
    .reduce<Record<string, number>>((acc, p) => {
      const month = new Date(p.paid_at!).toLocaleDateString("en-GB", { month: "short" });
      acc[month] = (acc[month] ?? 0) + koboToNaira(p.amount_kobo);
      return acc;
    }, {});
  const chartData = Object.entries(revenueByMonth).map(([month, revenue]) => ({ month, revenue }));

  const activity = (auditLog ?? []).slice(0, 8);

  return (
    <div>
      <PageHeader
        title="Platform Dashboard"
        description="A live look at schools, pupils and revenue across SchoolPay Lite."
      />

      {schoolsLoading ? (
        <p className="py-8 text-sm text-muted-foreground">Loading platform data…</p>
      ) : totalSchools === 0 ? (
        <EmptyState
          icon={Building2}
          title="No schools on the platform yet"
          description="Once you approve your first school, its stats will appear here."
        />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard className="stagger-1" label="Total schools" value={totalSchools} hint="On SchoolPay Lite" tone="navy" />
            <StatCard className="stagger-2" label="Total revenue" value={<Money value={totalRevenue} />} hint="Collections to date" tone="emerald" />
            <StatCard className="stagger-3" label="Payments" value={(payments ?? []).length} hint="Total transactions" tone="navy" />
          </div>

          {chartData.length > 0 ? (
            <SectionCard title="Revenue by month" description="Platform-wide collections.">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                    <defs>
                      <linearGradient id="rev-fill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--gold)" stopOpacity={0.35} />
                        <stop offset="100%" stopColor="var(--gold)" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="month" tickLine={false} axisLine={false} className="numeric text-xs" />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => `₦${(v / 1000000).toFixed(1)}m`}
                      className="numeric text-xs"
                      width={60}
                    />
                    <Tooltip
                      formatter={(v: number) => [`₦${v.toLocaleString("en-NG")}`, "Revenue"]}
                      contentStyle={{ borderRadius: 12, borderColor: "var(--border)", fontSize: 12 }}
                    />
                    <Area type="monotone" dataKey="revenue" stroke="var(--gold)" strokeWidth={2} fill="url(#rev-fill)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>
          ) : null}

          <SectionCard title="Recent activity" description="Latest platform-wide events.">
            {activity.length === 0 ? (
              <EmptyState icon={Activity} title="No activity yet" description="Platform events will appear here as they happen." />
            ) : (
              <ul className="divide-y divide-hairline">
                {activity.map((item) => (
                  <li key={item.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                    <span className="mt-0.5 rounded-full bg-gold-soft p-1.5">
                      <Activity className="size-3.5 text-gold" />
                    </span>
                    <div>
                      <p className="text-sm">{item.action ?? "—"}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {item.actor ?? "system"} · {formatDateTime(item.created_at)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </div>
      )}
    </div>
  );
}
