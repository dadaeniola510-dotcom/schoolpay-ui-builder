/**
 * Super Admin — flagged payment reversals.
 *
 * Read-only oversight of every payment_reversals row across all schools where
 * flagged = true. These are reversals the reversePaymentServer logic flagged
 * for review (e.g. the payment's fee credit was already consumed, so the
 * reversal could not be applied automatically). The query respects the
 * existing RLS — super_admin reads all schools, everyone else reads none.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Flag, Search } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, Pill, Money } from "@/components/dashboard/primitives";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useFlaggedReversals, useSchools, type PaymentReversalRow } from "@/lib/supabase-data";
import { koboToNaira, formatDateTime } from "@/lib/dashboard-utils";

export const Route = createFileRoute("/admin/reversals")({
  component: AdminReversals,
  head: () => ({
    meta: [
      { title: "Flagged Reversals — SchoolPay Lite Admin" },
      {
        name: "description",
        content: "Review payment reversals flagged across every school for manual oversight.",
      },
    ],
  }),
});

function AdminReversals() {
  const { data: reversals, loading } = useFlaggedReversals();
  const { data: schools } = useSchools();
  const [query, setQuery] = useState("");

  const schoolName = useMemo(() => {
    const map = new Map<string, string>();
    (schools ?? []).forEach((s) => map.set(s.id, s.name));
    return map;
  }, [schools]);

  const rows = reversals ?? [];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r: PaymentReversalRow) =>
      `${r.reason ?? ""} ${r.review_note ?? ""} ${schoolName.get(r.school_id) ?? ""} ${r.payment_id}`
        .toLowerCase()
        .includes(q),
    );
  }, [rows, query, schoolName]);

  return (
    <div>
      <PageHeader
        title="Flagged reversals"
        description="Reversals that need manual review — typically where a payment's fee credit was already consumed."
      />

      <SectionCard
        title={`Flagged (${filtered.length})`}
        actions={
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search reason, school, note…"
              className="w-64 pl-8"
            />
          </div>
        }
      >
        {loading ? (
          <p className="py-6 text-sm text-muted-foreground">Loading flagged reversals…</p>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Flag}
            title="No flagged reversals"
            description="Reversals that cannot be applied automatically will surface here for review."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Reversed</TableHead>
                <TableHead>School</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>Applied back</TableHead>
                <TableHead>Credit back</TableHead>
                <TableHead>Note</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="numeric whitespace-nowrap">{formatDateTime(r.reversed_at)}</TableCell>
                  <TableCell>
                    <span className="font-medium">{schoolName.get(r.school_id) ?? r.school_id.slice(0, 8)}</span>
                  </TableCell>
                  <TableCell className="max-w-xs">{r.reason}</TableCell>
                  <TableCell>
                    <Money value={koboToNaira(r.applied_reversed_kobo)} className="font-mono text-sm" />
                  </TableCell>
                  <TableCell>
                    <Money value={koboToNaira(r.credit_reversed_kobo)} className="font-mono text-sm" />
                  </TableCell>
                  <TableCell className="max-w-xs text-muted-foreground">{r.review_note ?? "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </SectionCard>

      {filtered.length > 0 && (
        <p className="mt-3 text-xs text-muted-foreground">
          <Pill tone="danger" className="mr-1.5">Flagged</Pill>
          The original payment row is always preserved — these entries record the reversal only.
        </p>
      )}
    </div>
  );
}
