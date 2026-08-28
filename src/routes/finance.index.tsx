import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Search, ReceiptText, Wallet, Users } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { StatCard, SectionCard, EmptyState, Money, DataToggleNote } from "@/components/dashboard/primitives";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  PUPILS,
  RECORDED_PAYMENTS_SEED,
  outstanding,
  type PaymentMethod,
  type Pupil,
  type RecordedPayment,
} from "@/lib/mock/finance";

export const Route = createFileRoute("/finance/")({
  head: () => ({
    meta: [
      { title: "Record Payment · SchoolPay Lite" },
      { name: "description", content: "Search a pupil and record a fee payment in seconds." },
      { property: "og:title", content: "Record Payment · SchoolPay Lite" },
      {
        property: "og:description",
        content: "Search a pupil and record a fee payment in seconds.",
      },
    ],
  }),
  component: FinanceRecordPayment,
});

const METHODS: PaymentMethod[] = ["Cash", "Bank transfer", "POS", "Online"];

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

let receiptCounter = 100543;

function FinanceRecordPayment() {
  const [hasData, setHasData] = useState(true);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("Cash");
  const [date, setDate] = useState(todayIso());
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [recorded, setRecorded] = useState<RecordedPayment[]>(RECORDED_PAYMENTS_SEED);

  const results = useMemo(() => {
    if (!hasData) return [];
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return PUPILS.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.studentId.toLowerCase().includes(q) ||
        p.className.toLowerCase().includes(q),
    ).slice(0, 8);
  }, [query, hasData]);

  const selected: Pupil | undefined = PUPILS.find((p) => p.id === selectedId);

  const todaysPayments = recorded.filter((r) => r.date === todayIso());
  const todaysTotal = todaysPayments.reduce((s, r) => s + r.amount, 0);
  const schoolOutstanding = PUPILS.reduce((s, p) => s + outstanding(p), 0);

  function selectPupil(p: Pupil) {
    setSelectedId(p.id);
    setAmount("");
    setReference("");
    setNotes("");
    setDate(todayIso());
    setMethod("Cash");
  }

  function submitPayment() {
    if (!selected) return;
    const amt = Number(amount);
    if (!amt || amt <= 0) {
      toast.error("Enter a valid amount greater than zero.");
      return;
    }
    const receiptNo = `RCT-${receiptCounter++}`;
    const payment: RecordedPayment = {
      receiptNo,
      pupilId: selected.id,
      pupilName: selected.name,
      studentId: selected.studentId,
      className: selected.className,
      amount: amt,
      method,
      date,
      reference: reference || `TRX-${Math.floor(10000 + Math.random() * 89999)}`,
      ...(notes ? { notes } : {}),
    };
    setRecorded((prev) => [payment, ...prev]);
    selected.paid += amt;
    toast.success(`Payment recorded — receipt ${receiptNo}`);
    setAmount("");
    setReference("");
    setNotes("");
  }

  const balanceAfter = selected ? Math.max(outstanding(selected) - (Number(amount) || 0), 0) : 0;

  return (
    <div>
      <PageHeader
        title="Record Payment"
        description="Search for a pupil and record a fee payment against their account."
        actions={
          <Button variant="outline" size="sm" onClick={() => setHasData((v) => !v)}>
            {hasData ? "Clear data" : "Restore data"}
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Payments recorded today" value={todaysPayments.length} tone="navy" />
        <StatCard label="Amount collected today" value={<Money value={todaysTotal} />} tone="emerald" />
        <StatCard label="Outstanding across school" value={<Money value={schoolOutstanding} />} tone="gold" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.1fr_1.4fr]">
        <SectionCard title="Find pupil" description="Search by name, student ID, or class.">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. Chiamaka, SPL-2201, JSS2"
              className="pl-9"
            />
          </div>

          {!hasData ? (
            <div className="mt-4">
              <DataToggleNote>Pupil records cleared. Restore data to search again.</DataToggleNote>
            </div>
          ) : query.trim() === "" ? (
            <p className="mt-4 text-sm text-muted-foreground">Start typing to find a pupil.</p>
          ) : results.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                icon={Users}
                title="No pupils found"
                description="Try a different name, student ID, or class."
              />
            </div>
          ) : (
            <ul className="mt-4 space-y-1.5">
              {results.map((p) => (
                <li key={p.id}>
                  <button
                    onClick={() => selectPupil(p)}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors",
                      selectedId === p.id
                        ? "border-gold bg-gold-soft"
                        : "border-hairline hover:bg-secondary/60",
                    )}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{p.name}</p>
                      <p className="numeric mt-0.5 text-xs text-muted-foreground">
                        {p.studentId} · {p.className}
                      </p>
                    </div>
                    <Money value={outstanding(p)} className="shrink-0 text-sm text-gold" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard
          title="Payment entry"
          description={selected ? `${selected.name} · ${selected.className}` : "Select a pupil to begin."}
        >
          {!selected ? (
            <EmptyState
              icon={ReceiptText}
              title="No pupil selected"
              description="Search and select a pupil on the left to record a payment."
            />
          ) : (
            <div className="grid gap-5 sm:grid-cols-[1.2fr_1fr]">
              <div className="space-y-4">
                <div>
                  <Label htmlFor="amount">Amount (₦)</Label>
                  <Input
                    id="amount"
                    className="numeric mt-1.5"
                    inputMode="numeric"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ""))}
                    placeholder="0"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Payment method</Label>
                    <Select value={method} onValueChange={(v) => setMethod(v as PaymentMethod)}>
                      <SelectTrigger className="mt-1.5">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {METHODS.map((m) => (
                          <SelectItem key={m} value={m}>
                            {m}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="date">Date</Label>
                    <Input
                      id="date"
                      type="date"
                      className="numeric mt-1.5"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                    />
                  </div>
                </div>
                <div>
                  <Label htmlFor="ref">Reference number</Label>
                  <Input
                    id="ref"
                    className="numeric mt-1.5"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="Auto-generated if left blank"
                  />
                </div>
                <div>
                  <Label htmlFor="notes">Notes</Label>
                  <Textarea
                    id="notes"
                    className="mt-1.5"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional note about this payment"
                  />
                </div>
                <Button onClick={submitPayment} className="w-full">
                  Record payment
                </Button>
              </div>

              <div className="rounded-xl border border-hairline bg-secondary/40 p-4">
                <h3 className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">
                  Summary
                </h3>
                <dl className="mt-3 space-y-2.5 text-sm">
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">Fee total</dt>
                    <dd><Money value={selected.feeTotal} /></dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">Paid to date</dt>
                    <dd><Money value={selected.paid} /></dd>
                  </div>
                  <div className="flex items-center justify-between border-t border-hairline pt-2.5">
                    <dt className="text-muted-foreground">Outstanding</dt>
                    <dd className="text-gold"><Money value={outstanding(selected)} /></dd>
                  </div>
                  <div className="flex items-center justify-between border-t border-hairline pt-2.5">
                    <dt className="text-muted-foreground">Balance after payment</dt>
                    <dd className="text-emerald"><Money value={balanceAfter} /></dd>
                  </div>
                </dl>
              </div>
            </div>
          )}
        </SectionCard>
      </div>

      <div className="mt-6">
        <SectionCard title="Recorded today" description="Payments entered in this session.">
          {recorded.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title="No payments recorded yet"
              description="Payments you record will appear here with a receipt number."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-hairline text-left text-xs uppercase tracking-[0.08em] text-muted-foreground">
                    <th className="py-2 pr-4">Receipt</th>
                    <th className="py-2 pr-4">Pupil</th>
                    <th className="py-2 pr-4">Class</th>
                    <th className="py-2 pr-4">Method</th>
                    <th className="py-2 pr-4">Date</th>
                    <th className="py-2 pr-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {recorded.map((r) => (
                    <tr key={r.receiptNo} className="border-b border-hairline last:border-0">
                      <td className="numeric py-2.5 pr-4">{r.receiptNo}</td>
                      <td className="py-2.5 pr-4">
                        <div>{r.pupilName}</div>
                        <div className="numeric text-xs text-muted-foreground">{r.studentId}</div>
                      </td>
                      <td className="py-2.5 pr-4">{r.className}</td>
                      <td className="py-2.5 pr-4">{r.method}</td>
                      <td className="numeric py-2.5 pr-4">{r.date}</td>
                      <td className="py-2.5 pr-4 text-right">
                        <Money value={r.amount} className="text-emerald" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
