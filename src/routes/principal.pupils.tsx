import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { GraduationCap, Search, RotateCcw, Trash2 } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, Pill, Money, StatCard, DataToggleNote } from "@/components/dashboard/primitives";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CLASSES, PUPILS, outstanding, type Pupil, type PaymentPlanStatus } from "@/lib/mock/principal";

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

const planTone: Record<PaymentPlanStatus, "gold" | "emerald" | "slate" | "danger"> = {
  "Full payment": "emerald",
  "Instalments — on track": "gold",
  "Instalments — behind": "danger",
  "No plan": "slate",
};

const STATUS_OPTIONS: (PaymentPlanStatus | "All")[] = [
  "All",
  "Full payment",
  "Instalments — on track",
  "Instalments — behind",
  "No plan",
];

function PupilsPage() {
  const [pupils, setPupils] = useState<Pupil[] | null>(PUPILS);
  const [query, setQuery] = useState("");
  const [classFilter, setClassFilter] = useState<string>("All");
  const [statusFilter, setStatusFilter] = useState<PaymentPlanStatus | "All">("All");

  const list = pupils ?? [];

  const filtered = useMemo(() => {
    return list.filter((p) => {
      const matchesQuery =
        query.trim() === "" ||
        p.name.toLowerCase().includes(query.toLowerCase()) ||
        p.studentId.toLowerCase().includes(query.toLowerCase());
      const matchesClass = classFilter === "All" || p.className === classFilter;
      const matchesStatus = statusFilter === "All" || p.planStatus === statusFilter;
      return matchesQuery && matchesClass && matchesStatus;
    });
  }, [list, query, classFilter, statusFilter]);

  const totalFee = list.reduce((sum, p) => sum + p.feeTotal, 0);
  const totalPaid = list.reduce((sum, p) => sum + p.paid, 0);
  const totalOutstanding = totalFee - totalPaid;
  const behind = list.filter((p) => p.planStatus === "Instalments — behind").length;

  return (
    <div>
      <PageHeader
        title="Pupils & Payments"
        description="School-wide roster of pupils, fee balances, and payment plan status."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total pupils" value={list.length} className="stagger-1" />
        <StatCard label="Total fees" value={<Money value={totalFee} />} tone="navy" className="stagger-2" />
        <StatCard label="Collected" value={<Money value={totalPaid} />} tone="emerald" className="stagger-3" />
        <StatCard label="Outstanding" value={<Money value={totalOutstanding} />} tone="gold" hint={`${behind} instalment plan(s) behind`} className="stagger-4" />
      </div>

      <div className="mt-6">
        <SectionCard
          title="Pupil roster"
          description="Search and filter across the school."
          actions={
            pupils === null ? (
              <Button size="sm" variant="outline" onClick={() => { setPupils(PUPILS); toast.success("Sample data restored"); }}>
                <RotateCcw className="mr-1 size-3.5" /> Restore data
              </Button>
            ) : (
              <Button size="sm" variant="outline" onClick={() => { setPupils(null); toast("Pupil data cleared"); }}>
                <Trash2 className="mr-1 size-3.5" /> Clear data
              </Button>
            )
          }
        >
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
                {CLASSES.map((c) => (
                  <SelectItem key={c} value={c}>{c}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as PaymentPlanStatus | "All")}>
              <SelectTrigger className="w-full sm:w-[220px]"><SelectValue placeholder="Payment status" /></SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map((s) => (
                  <SelectItem key={s} value={s}>{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {pupils === null ? (
            <EmptyState
              icon={GraduationCap}
              title="Pupil data cleared"
              description="Restore sample data to browse the school roster again."
              actionLabel="Restore data"
              onAction={() => { setPupils(PUPILS); toast.success("Sample data restored"); }}
            />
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
                  {filtered.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium">{p.name}</TableCell>
                      <TableCell className="numeric text-muted-foreground">{p.studentId}</TableCell>
                      <TableCell>{p.className}</TableCell>
                      <TableCell className="text-right"><Money value={p.feeTotal} /></TableCell>
                      <TableCell className="text-right"><Money value={p.paid} /></TableCell>
                      <TableCell className="text-right"><Money value={outstanding(p)} /></TableCell>
                      <TableCell>
                        <Pill tone={planTone[p.planStatus]}>{p.planStatus}</Pill>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          {pupils !== null ? (
            <div className="mt-4">
              <DataToggleNote>Showing {filtered.length} of {list.length} pupils.</DataToggleNote>
            </div>
          ) : null}
        </SectionCard>
      </div>
    </div>
  );
}
