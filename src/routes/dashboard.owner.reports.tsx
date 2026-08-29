import { createFileRoute } from "@tanstack/react-router";
import { FileBarChart } from "lucide-react";
import { useState } from "react";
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
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { COLLECTION_BY_CLASS, COLLECTION_BY_MONTH, OWNER } from "@/lib/mock/owner";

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
  const [empty, setEmpty] = useState(false);

  const totalExpected = COLLECTION_BY_CLASS.reduce((s, c) => s + c.expected, 0);
  const totalCollected = COLLECTION_BY_CLASS.reduce((s, c) => s + c.collected, 0);

  return (
    <div>
      <PageHeader
        title="Reports"
        description={`Fee collection for ${OWNER.term}. Read-only financial visibility.`}
        actions={
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <Switch checked={empty} onCheckedChange={setEmpty} />
            Preview empty state
          </label>
        }
      />

      {empty ? (
        <EmptyState
          icon={FileBarChart}
          title="No report data yet"
          description="Reports appear once finance staff start recording payments for the current term."
          actionLabel="Show reports"
          onAction={() => setEmpty(false)}
        />
      ) : (
        <div className="space-y-6">
          <SectionCard title="Collections by month" description="Payments recorded over the last 6 months.">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={COLLECTION_BY_MONTH} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="owner-fill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--emerald)" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="var(--emerald)" stopOpacity={0.02} />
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
                    formatter={(v: number) => [`₦${v.toLocaleString("en-NG")}`, "Collected"]}
                    contentStyle={{ borderRadius: 12, borderColor: "var(--border)", fontSize: 12 }}
                  />
                  <Area type="monotone" dataKey="collected" stroke="var(--emerald)" strokeWidth={2} fill="url(#owner-fill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>

          <SectionCard
            title="Collection by class"
            description={`${((totalCollected / totalExpected) * 100).toFixed(0)}% of expected fees collected this term.`}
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
                  {COLLECTION_BY_CLASS.map((c) => {
                    const pct = Math.round((c.collected / c.expected) * 100);
                    return (
                      <TableRow key={c.className} className="border-hairline">
                        <TableCell className="font-medium">{c.className}</TableCell>
                        <TableCell className="numeric text-right">{c.pupils}</TableCell>
                        <TableCell className="text-right">
                          <Money value={c.collected} />
                        </TableCell>
                        <TableCell className="text-right text-muted-foreground">
                          <Money value={c.expected} />
                        </TableCell>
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
                    <TableCell className="numeric text-right">
                      {COLLECTION_BY_CLASS.reduce((s, c) => s + c.pupils, 0)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Money value={totalCollected} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Money value={totalExpected} />
                    </TableCell>
                    <TableCell />
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </SectionCard>
        </div>
      )}
    </div>
  );
}
