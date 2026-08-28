import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ScrollText, Search } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState } from "@/components/dashboard/primitives";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { auditLogSeed } from "@/lib/mock/admin";

export const Route = createFileRoute("/admin/audit")({
  component: AdminAudit,
  head: () => ({
    meta: [
      { title: "Audit Log — SchoolPay Lite Admin" },
      { name: "description", content: "Search and filter the platform-wide administrative audit trail." },
      { property: "og:title", content: "Audit Log — SchoolPay Lite Admin" },
      { property: "og:description", content: "Search and filter the platform-wide administrative audit trail." },
    ],
  }),
});

const roles = ["All roles", "Platform Admin", "System"];
const ranges = ["All time", "Last 24 hours", "Last 7 days", "Last 30 days"];

function AdminAudit() {
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("All roles");
  const [range, setRange] = useState("All time");

  const filtered = useMemo(() => {
    return auditLogSeed.filter((entry) => {
      const matchesQuery =
        query.trim().length === 0 ||
        `${entry.actor} ${entry.action} ${entry.target}`.toLowerCase().includes(query.toLowerCase());
      const matchesRole = role === "All roles" || entry.role === role;
      return matchesQuery && matchesRole;
    });
  }, [query, role]);

  return (
    <div>
      <PageHeader
        title="Audit Log"
        description="A record of every sensitive action taken across the platform."
      />

      <SectionCard
        title={`Entries (${filtered.length})`}
        actions={
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search actor, action, target..."
                className="w-64 pl-8"
              />
            </div>
            <Select value={role} onValueChange={setRole}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {roles.map((r) => (
                  <SelectItem key={r} value={r}>
                    {r}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={range} onValueChange={setRange}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ranges.map((r) => (
                  <SelectItem key={r} value={r}>
                    {r}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        }
      >
        {filtered.length === 0 ? (
          <EmptyState
            icon={ScrollText}
            title="No matching entries"
            description="Try widening your search or resetting the filters."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Timestamp</TableHead>
                <TableHead>Actor</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Target</TableHead>
                <TableHead>IP</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell className="numeric whitespace-nowrap">{entry.timestamp}</TableCell>
                  <TableCell>{entry.actor}</TableCell>
                  <TableCell className="text-muted-foreground">{entry.role}</TableCell>
                  <TableCell>{entry.action}</TableCell>
                  <TableCell>{entry.target}</TableCell>
                  <TableCell className="numeric text-muted-foreground">{entry.ip}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </SectionCard>
    </div>
  );
}
