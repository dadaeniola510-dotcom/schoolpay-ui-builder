import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Building2, Search } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, Pill, Money } from "@/components/dashboard/primitives";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { schoolsSeed, type School, type SchoolStatus } from "@/lib/mock/admin";

export const Route = createFileRoute("/admin/schools")({
  component: AdminSchools,
  head: () => ({
    meta: [
      { title: "All Schools — SchoolPay Lite Admin" },
      { name: "description", content: "Browse, search and manage every school on SchoolPay Lite." },
      { property: "og:title", content: "All Schools — SchoolPay Lite Admin" },
      { property: "og:description", content: "Browse, search and manage every school on SchoolPay Lite." },
    ],
  }),
});

const statusTone: Record<SchoolStatus, "emerald" | "danger" | "slate"> = {
  Active: "emerald",
  Suspended: "danger",
  Provisional: "slate",
};

function AdminSchools() {
  const [schools, setSchools] = useState<School[]>(schoolsSeed);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"All" | SchoolStatus>("All");
  const [cleared, setCleared] = useState(false);

  const filtered = useMemo(() => {
    if (cleared) return [];
    return schools.filter((s) => {
      const matchesQuery = s.name.toLowerCase().includes(query.toLowerCase());
      const matchesStatus = status === "All" || s.status === status;
      return matchesQuery && matchesStatus;
    });
  }, [schools, query, status, cleared]);

  function toggleStatus(id: string) {
    setSchools((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        const nextStatus: SchoolStatus = s.status === "Suspended" ? "Active" : "Suspended";
        toast.success(`${s.name} ${nextStatus === "Suspended" ? "suspended" : "reactivated"}.`);
        return { ...s, status: nextStatus };
      }),
    );
  }

  return (
    <div>
      <PageHeader
        title="All Schools"
        description="Every school registered on SchoolPay Lite, with tier and revenue at a glance."
        actions={
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <Switch checked={cleared} onCheckedChange={setCleared} />
            Clear data
          </label>
        }
      />

      <SectionCard
        title={`Schools (${filtered.length})`}
        actions={
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search schools..."
                className="w-56 pl-8"
              />
            </div>
            <Select value={status} onValueChange={(v) => setStatus(v as typeof status)}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All statuses</SelectItem>
                <SelectItem value="Active">Active</SelectItem>
                <SelectItem value="Suspended">Suspended</SelectItem>
                <SelectItem value="Provisional">Provisional</SelectItem>
              </SelectContent>
            </Select>
          </div>
        }
      >
        {filtered.length === 0 ? (
          <EmptyState
            icon={Building2}
            title={cleared ? "No school data" : "No schools match your filters"}
            description={
              cleared
                ? "Turn off clear data to see the full school list again."
                : "Try a different search term or status filter."
            }
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Tier</TableHead>
                <TableHead>Verification</TableHead>
                <TableHead className="text-right">Pupils</TableHead>
                <TableHead className="text-right">Revenue</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-medium">{s.name}</TableCell>
                  <TableCell>
                    <Pill tone={statusTone[s.status]}>{s.status}</Pill>
                  </TableCell>
                  <TableCell>{s.tier}</TableCell>
                  <TableCell>
                    <Pill tone={s.verification === "Verified" ? "gold" : "slate"}>{s.verification}</Pill>
                  </TableCell>
                  <TableCell className="numeric text-right">{s.pupils.toLocaleString("en-NG")}</TableCell>
                  <TableCell className="text-right">
                    <Money value={s.revenue} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="outline" size="sm" onClick={() => toggleStatus(s.id)}>
                      {s.status === "Suspended" ? "Reactivate" : "Suspend"}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </SectionCard>
    </div>
  );
}
