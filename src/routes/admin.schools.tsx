import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Building2, Search } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, Pill } from "@/components/dashboard/primitives";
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
import { useSchools, type SchoolRow } from "@/lib/supabase-data";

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

function statusTone(status: string | null): "emerald" | "danger" | "slate" {
  if (status === "active") return "emerald";
  if (status === "suspended") return "danger";
  return "slate";
}

function AdminSchools() {
  const { data: schools, loading } = useSchools();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All");

  const schoolList = schools ?? [];

  const filtered = useMemo(() => {
    return schoolList.filter((s) => {
      const matchesQuery = (s.name ?? "").toLowerCase().includes(query.toLowerCase());
      const matchesStatus = status === "All" || s.status === status;
      return matchesQuery && matchesStatus;
    });
  }, [schoolList, query, status]);

  return (
    <div>
      <PageHeader
        title="All Schools"
        description="Every school registered on SchoolPay Lite."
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
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All statuses</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="suspended">Suspended</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
              </SelectContent>
            </Select>
          </div>
        }
      >
        {loading ? (
          <p className="py-6 text-sm text-muted-foreground">Loading schools…</p>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No schools match your filters"
            description="Try a different search term or status filter."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Email</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-medium">{s.name}</TableCell>
                  <TableCell>
                    <Pill tone={statusTone(s.status)}>{s.status ?? "—"}</Pill>
                  </TableCell>
                  <TableCell>{s.plan ?? "—"}</TableCell>
                  <TableCell className="text-muted-foreground">{s.email ?? "—"}</TableCell>
                  <TableCell className="text-right">
                    <Button variant="outline" size="sm" onClick={() => toast(`School ${s.name} details`)}>
                      View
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
