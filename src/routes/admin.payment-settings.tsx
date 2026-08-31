import { createFileRoute } from "@tanstack/react-router";
import { Loader2, Wallet, ShieldCheck } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, Pill, EmptyState } from "@/components/dashboard/primitives";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useSchools } from "@/lib/supabase-data";

export const Route = createFileRoute("/admin/payment-settings")({
  head: () => ({
    meta: [
      { title: "Payment Settings — SchoolPay Lite" },
      {
        name: "description",
        content: "Platform Paystack configuration and per-school settlement accounts.",
      },
    ],
  }),
  component: PaymentSettingsPage,
});

function PaymentSettingsPage() {
  const { data: schools, loading } = useSchools();

  const connected = Boolean(
    typeof process !== "undefined" && process.env?.["PAYSTACK_SECRET_KEY"],
  );

  return (
    <div>
      <PageHeader
        title="Payment Settings"
        description="Paystack integration status and settlement account details for each school."
      />

      <SectionCard
        title="Paystack connection"
        description="The platform uses a single Paystack secret key (managed securely) to process all subscription and fee payments."
        actions={
          <Pill tone={connected ? "emerald" : "danger"}>
            <ShieldCheck className="size-3" /> {connected ? "Connected" : "Not configured"}
          </Pill>
        }
      >
        <div className="flex items-center gap-3 rounded-lg border border-hairline bg-secondary/40 p-4">
          <div className="rounded-full bg-gold-soft p-2.5">
            <Wallet className="size-4 text-gold" />
          </div>
          <div>
            <p className="text-sm font-medium">Secret key (platform-managed)</p>
            <p className="text-xs text-muted-foreground">
              The key is stored encrypted and never exposed to the browser. Webhook events are
              received at <code className="font-mono">/api/paystack-webhook</code>.
            </p>
          </div>
        </div>
      </SectionCard>

      <div className="mt-6">
        <SectionCard title="School settlement accounts" description="Bank details each school provided for Paystack settlement.">
          {loading ? (
            <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Loading schools…
            </div>
          ) : !schools || schools.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title="No schools yet"
              description="Schools that configure settlement details will appear here."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>School</TableHead>
                  <TableHead>Settlement bank</TableHead>
                  <TableHead>Account number</TableHead>
                  <TableHead>Subaccount code</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {schools.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">{s.name}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {s.settlement_bank || "—"}
                    </TableCell>
                    <TableCell className="numeric text-muted-foreground">
                      {s.account_number || "—"}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {s.paystack_subaccount_code || "—"}
                    </TableCell>
                    <TableCell>
                      <Pill tone={s.paystack_subaccount_code ? "emerald" : "slate"}>
                        {s.paystack_subaccount_code ? "Ready" : "Pending"}
                      </Pill>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
