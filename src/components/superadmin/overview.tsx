import { useState } from "react";
import { Activity } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Switch } from "@/components/ui/switch";
import { EmptyState, Panel, SectionHeader } from "./shared";

const revenueSeries = [
  { month: "Jun", revenue: 5_100_000 },
  { month: "Jul", revenue: 5_640_000 },
  { month: "Aug", revenue: 6_020_000 },
  { month: "Sep", revenue: 7_480_000 },
  { month: "Oct", revenue: 8_150_000 },
  { month: "Nov", revenue: 9_320_000 },
];

const activity = [
  { text: "Kings & Queens College upgraded to Custom tier", when: "12 minutes ago" },
  { text: "Trinity Model Academy approved provisionally", when: "1 hour ago" },
  { text: "Manual payment confirmed for Unity Comprehensive High", when: "3 hours ago" },
  { text: "Rainbow Kiddies Nursery suspended for non-payment", when: "Yesterday" },
  { text: "New school submission: Grace Covenant College", when: "2 days ago" },
];

export function DashboardHome() {
  const [empty, setEmpty] = useState(false);

  const cards = empty
    ? [
        { label: "Total Schools", value: "0", sub: "No schools registered yet" },
        { label: "Total Pupils", value: "0", sub: "No enrolments yet" },
        { label: "Total Revenue", value: "₦0", sub: "No payments recorded" },
      ]
    : [
        { label: "Total Schools", value: "7", sub: "Across 6 Nigerian states" },
        { label: "Total Pupils", value: "5,395", sub: "Enrolled on SchoolPay Lite" },
        { label: "Total Revenue", value: "₦23,910,000", sub: "2025/2026 First Term to date" },
      ];

  return (
    <div className="animate-load-in">
      <SectionHeader
        title="Platform Dashboard"
        description="A live look at schools, pupils and revenue across SchoolPay Lite."
        action={
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <Switch checked={empty} onCheckedChange={setEmpty} />
            Show empty platform
          </label>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((c) => (
          <Panel key={c.label} className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {c.label}
            </p>
            <p className="num mt-3 text-3xl font-semibold text-foreground">{c.value}</p>
            <p className="mt-2 text-sm text-muted-foreground">{c.sub}</p>
          </Panel>
        ))}
      </div>

      <Panel className="mt-6 p-5">
        <p className="font-display text-lg font-semibold">Revenue trend</p>
        <p className="mt-1 text-sm text-muted-foreground">Confirmed subscription revenue by month.</p>
        <div className="mt-5 h-64">
          {empty ? (
            <EmptyState
              title="No revenue yet"
              body="Once subscription payments are confirmed, the trend will appear here."
            />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueSeries} margin={{ left: 8, right: 8, top: 8 }}>
                <defs>
                  <linearGradient id="sp-rev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--brass-gold)" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="var(--brass-gold)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis
                  dataKey="month"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 12, fill: "var(--slate)" }}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={64}
                  tick={{ fontSize: 12, fill: "var(--slate)" }}
                  tickFormatter={(v: number) => `₦${(v / 1_000_000).toFixed(1)}m`}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    border: "1px solid var(--border)",
                    background: "var(--card)",
                    fontSize: 12,
                  }}
                  formatter={(v: number) => [`₦${v.toLocaleString("en-NG")}`, "Revenue"]}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="var(--brass-gold)"
                  strokeWidth={2}
                  fill="url(#sp-rev)"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </Panel>

      <Panel className="mt-6">
        <div className="border-b border-border px-5 py-4">
          <p className="font-display text-lg font-semibold">Recent activity</p>
          <p className="mt-1 text-sm text-muted-foreground">Latest platform-wide events.</p>
        </div>
        {empty ? (
          <EmptyState title="Nothing has happened yet" body="Platform events will be listed here as they occur." />
        ) : (
          <ul>
            {activity.map((a) => (
              <li
                key={a.text}
                className="flex items-start gap-3 border-b border-border px-5 py-4 last:border-b-0"
              >
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted">
                  <Activity className="h-3.5 w-3.5 text-slate" />
                </span>
                <div>
                  <p className="text-sm text-foreground">{a.text}</p>
                  <p className="text-xs text-muted-foreground">{a.when}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
