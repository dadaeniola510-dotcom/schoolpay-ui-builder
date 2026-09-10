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
import { useAuditLog } from "@/lib/supabase-data";
import { formatDateTime } from "@/lib/dashboard-utils";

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

function AdminAudit() {
  const { data: auditLog, loading } = useAuditLog(100);
  const [query, setQuery] = useState("");

  const entries = auditLog ?? [];

  const filtered = useMemo(() => {
    return entries.filter((entry) => {
      if (query.trim().length === 0) return true;
      return `${entry.actor ?? ""} ${entry.action ?? ""} ${entry.entity ?? ""}`
        .toLowerCase()
        .includes(query.toLowerCase());
    });
  }, [entries, query]);

  return (
    <div>
      <PageHeader
        title="Audit Log"
        description="A record of every sensitive action taken across the platform."
      />

      <SectionCard
        title={`Entries (${filtered.length})`}
        actions={
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search actor, action, target..."
              className="w-64 pl-8"
            />
          </div>
        }
      >
        {loading ? (
          <p className="py-6 text-sm text-muted-foreground">Loading audit log…</p>
        ) : filtered.length === 0 ? (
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
                <TableHead>Action</TableHead>
                <TableHead>Entity</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell className="numeric whitespace-nowrap">{formatDateTime(entry.created_at)}</TableCell>
                  <TableCell>{entry.actor ?? "—"}</TableCell>
                  <TableCell>{entry.action ?? "—"}</TableCell>
                  <TableCell>{entry.entity ?? "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </SectionCard>
    </div>
  );
}
