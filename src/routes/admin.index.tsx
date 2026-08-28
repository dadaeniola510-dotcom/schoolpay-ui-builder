import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Building2, Users, Wallet, Sparkles, Activity } from "lucide-react";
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
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import { recentActivitySeed, revenueByMonth, schoolsSeed } from "@/lib/mock/admin";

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
  const [empty, setEmpty] = useState(false);

  const totalSchools = schoolsSeed.length;
  const totalPupils = schoolsSeed.reduce((sum, s) => sum + s.pupils, 0);
  const totalRevenue = schoolsSeed.reduce((sum, s) => sum + s.revenue, 0);

  return (
    <div>
      <PageHeader
        title="Platform Dashboard"
        description="A live look at schools, pupils and revenue across SchoolPay Lite."
        actions={
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <Switch checked={empty} onCheckedChange={setEmpty} />
            Show empty platform
          </label>
        }
      />

      {empty ? (
        <EmptyState
          icon={Building2}
          title="No schools on the platform yet"
          description="Once you approve your first school, its stats will appear here — pupils, revenue and activity, all in one view."
          actionLabel="Go to approvals queue"
          onAction={() => setEmpty(false)}
        />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard
              className="stagger-1"
              label="Total schools"
              value={totalSchools}
              hint="Across 6 Nigerian states"
              tone="navy"
            />
            <StatCard
              className="stagger-2"
              label="Total pupils"
              value={totalPupils.toLocaleString("en-NG")}
              hint="Enrolled on SchoolPay Lite"
              tone="navy"
            />
            <StatCard
              className="stagger-3"
              label="Total revenue"
              value={<Money value={totalRevenue} />}
              hint="2025/2026 First Term to date"
              tone="emerald"
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <SectionCard title="Founding School Program" description="Limited-time launch offer claims.">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Claimed</span>
                <span className="numeric font-semibold text-gold">9 / 15</span>
              </div>
              <Progress value={(9 / 15) * 100} className="mt-3 h-2" />
            </SectionCard>
            <SectionCard title="Free tier" description="Small-school free plan claims.">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Claimed</span>
                <span className="numeric font-semibold text-emerald">4 / 10</span>
              </div>
              <Progress value={(4 / 10) * 100} className="mt-3 h-2" />
            </SectionCard>
          </div>

          <SectionCard title="Revenue by month" description="Platform-wide collections, last 6 months.">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={revenueByMonth} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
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
                    contentStyle={{
                      borderRadius: 12,
                      borderColor: "var(--border)",
                      fontSize: 12,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="var(--gold)"
                    strokeWidth={2}
                    fill="url(#rev-fill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>

          <SectionCard title="Recent activity" description="Latest platform-wide events.">
            <ul className="divide-y divide-hairline">
              {recentActivitySeed.map((item) => (
                <li key={item.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                  <span className="mt-0.5 rounded-full bg-gold-soft p-1.5">
                    <Activity className="size-3.5 text-gold" />
                  </span>
                  <div>
                    <p className="text-sm">{item.text}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{item.time}</p>
                  </div>
                </li>
              ))}
            </ul>
          </SectionCard>
        </div>
      )}
    </div>
  );
}
