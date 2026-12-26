import { useCallback, useEffect, useState } from "react";
import { Activity, AlertTriangle, ClipboardCheck, Wallet } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { getPlatformOverviewServer, type PlatformOverview } from "@/lib/platform-admin.server";
import { formatDate, formatDateTime, naira } from "@/lib/dashboard-utils";
import { EmptyState, Panel, SectionHeader } from "./shared";

type Ok = Extract<PlatformOverview, { ok: true }>;

/** Loads live platform numbers (admin-only server function). */
export function usePlatformOverview() {
  const [overview, setOverview] = useState<Ok | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => {
    setLoading(true);
    getPlatformOverviewServer()
      .then((r) => {
        if (r.ok) {
          setOverview(r);
          setError(null);
        } else setError(r.error);
      })
      .catch(() => setError("Could not load platform data."))
      .finally(() => setLoading(false));
  }, []);
  useEffect(reload, [reload]);
  return { overview, loading, error, reload };
}

export function DashboardHome() {
  const { overview: o, loading, error } = usePlatformOverview();

  if (loading) return <p className="py-8 text-sm text-muted-foreground">Loading platform data…</p>;
  if (error || !o) return <EmptyState title="Could not load the dashboard" body={error ?? "Please refresh."} />;

  const cards = [
    { label: "Schools", value: String(o.schools.total), sub: `${o.schools.active} active · ${o.schools.suspended} suspended` },
    { label: "Pupils", value: o.pupils.toLocaleString("en-NG"), sub: "Enrolled across all schools" },
    { label: "Licences paid", value: String(o.licencesPaid), sub: `of ${o.schools.active} active schools` },
    {
      label: "Revenue collected",
      value: naira((o.licenceRevenueKobo + o.aiRevenueKobo) / 100),
      sub: "Licence, management fees and Premium AI",
    },
  ];

  const attention = [
    o.schools.pending > 0 && { icon: ClipboardCheck, text: `${o.schools.pending} school${o.schools.pending === 1 ? "" : "s"} waiting for approval` },
    o.awaitingConfirmation > 0 && { icon: Wallet, text: `${o.awaitingConfirmation} bank transfer${o.awaitingConfirmation === 1 ? "" : "s"} waiting for confirmation` },
    o.renewalsDue.length > 0 && { icon: AlertTriangle, text: `${o.renewalsDue.length} school${o.renewalsDue.length === 1 ? "" : "s"} with support ending within 45 days` },
  ].filter(Boolean) as { icon: typeof Wallet; text: string }[];

  const hasRevenue = o.monthly.some((m) => m.revenue > 0);

  return (
    <div className="animate-load-in">
      <SectionHeader title="Platform Dashboard" description="A live look at schools, pupils and revenue across SchoolPay Lite." />

      {attention.length > 0 && (
        <Panel className="mb-6 border-brass-gold/40 bg-brass-gold/5 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-brass-gold">Needs your attention</p>
          <ul className="mt-2 space-y-1.5">
            {attention.map((a) => (
              <li key={a.text} className="flex items-center gap-2 text-sm text-foreground">
                <a.icon className="size-4 text-brass-gold" />
                {a.text}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <Panel key={c.label} className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{c.label}</p>
            <p className="num mt-3 text-3xl font-semibold text-foreground">{c.value}</p>
            <p className="mt-2 text-sm text-muted-foreground">{c.sub}</p>
          </Panel>
        ))}
      </div>

      <Panel className="mt-6 p-5">
        <p className="font-display text-lg font-semibold">Revenue, last 6 months</p>
        <p className="mt-1 text-sm text-muted-foreground">Confirmed payments to SchoolPay Lite (not school fees).</p>
        <div className="mt-5 h-64">
          {!hasRevenue ? (
            <EmptyState title="No revenue yet" body="Once licence or management-fee payments are confirmed, the trend will appear here." />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={o.monthly} margin={{ left: 8, right: 8, top: 8 }}>
                <defs>
                  <linearGradient id="sp-rev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--brass-gold)" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="var(--brass-gold)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "var(--slate)" }} />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={64}
                  tick={{ fontSize: 12, fill: "var(--slate)" }}
                  tickFormatter={(v: number) => `₦${(v / 1_000_000).toFixed(1)}m`}
                />
                <Tooltip
                  contentStyle={{ borderRadius: 12, border: "1px solid var(--border)", background: "var(--card)", fontSize: 12 }}
                  formatter={(v: number) => [`₦${v.toLocaleString("en-NG")}`, "Revenue"]}
                />
                <Area type="monotone" dataKey="revenue" stroke="var(--brass-gold)" strokeWidth={2} fill="url(#sp-rev)" />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </Panel>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel>
          <div className="border-b border-border px-5 py-4">
            <p className="font-display text-lg font-semibold">Support renewals</p>
            <p className="mt-1 text-sm text-muted-foreground">Active schools whose support year ends within 45 days.</p>
          </div>
          {o.renewalsDue.length === 0 ? (
            <EmptyState title="Nothing due soon" body="Schools approaching renewal will be listed here." />
          ) : (
            <ul>
              {o.renewalsDue.map((r) => (
                <li key={r.id} className="flex items-center justify-between border-b border-border px-5 py-3.5 last:border-b-0">
                  <p className="text-sm text-foreground">{r.name}</p>
                  <p className="num text-xs text-muted-foreground">{formatDate(r.endsOn.slice(0, 10))}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel>
          <div className="border-b border-border px-5 py-4">
            <p className="font-display text-lg font-semibold">Recent activity</p>
            <p className="mt-1 text-sm text-muted-foreground">Latest recorded platform events.</p>
          </div>
          {o.activity.length === 0 ? (
            <EmptyState title="Nothing recorded yet" body="Approvals, suspensions and confirmations will be listed here." />
          ) : (
            <ul>
              {o.activity.map((a) => (
                <li key={a.id} className="flex items-start gap-3 border-b border-border px-5 py-4 last:border-b-0">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted">
                    <Activity className="h-3.5 w-3.5 text-slate" />
                  </span>
                  <div>
                    <p className="text-sm text-foreground">{a.text}</p>
                    <p className="text-xs text-muted-foreground">{formatDateTime(a.at)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
