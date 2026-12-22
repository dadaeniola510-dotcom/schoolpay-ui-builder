import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Search, ReceiptText, Wallet, Users } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { StatCard, SectionCard, EmptyState, Money } from "@/components/dashboard/primitives";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth-context";
import {
  useSchoolPupils,
  useClasses,
  useInvoices,
  useSchoolPayments,
  type PupilRow,
  type InvoiceRow,
} from "@/lib/supabase-data";
import { koboToNaira, outstanding, formatDate, isSchoolFeePayment } from "@/lib/dashboard-utils";
import { recordManualPaymentServer } from "@/lib/manual-payments.server";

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

/** Offline methods only — online payments arrive via the Paystack flow. */
const METHODS = ["Cash", "Bank transfer"];
const METHOD_CHANNELS: Record<string, "cash" | "bank_transfer"> = {
  Cash: "cash",
  "Bank transfer": "bank_transfer",
};
const CHANNEL_LABELS: Record<string, string> = {
  paystack: "Paystack",
  cash: "Cash",
  bank_transfer: "Bank transfer",
  ussd: "USSD",
};

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function pupilName(p: PupilRow): string {
  return [p.first_name, p.last_name].filter(Boolean).join(" ") || "—";
}

function FinanceRecordPayment() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: pupils, loading } = useSchoolPupils(schoolId);
  const { data: classes } = useClasses(schoolId);
  const { data: invoices, reload: reloadInvoices } = useInvoices(schoolId);
  const { data: payments, reload: reloadPayments } = useSchoolPayments(schoolId);

  const [query, setQuery] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [sortBy, setSortBy] = useState("name-asc");
  const [busy, setBusy] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("Cash");
  const [date, setDate] = useState(todayIso());
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");

  const pupilList = pupils ?? [];
  const invoiceList = invoices ?? [];
  const paymentList = (payments ?? []).filter(isSchoolFeePayment);

  const invoiceByPupil = useMemo(() => {
    const map = new Map<string, InvoiceRow>();
    invoiceList.forEach((i) => {
      if (i.pupil_id) map.set(i.pupil_id, i);
    });
    return map;
  }, [invoiceList]);

  const classNameById = useMemo(() => {
    const map = new Map<string, string>();
    (classes ?? []).forEach((c) => map.set(c.id, c.name));
    return map;
  }, [classes]);

  const results = useMemo(() => {
    let list = pupilList;
    if (classFilter !== "all") list = list.filter((p) => p.class_id === classFilter);
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (p) =>
          pupilName(p).toLowerCase().includes(q) ||
          (p.admission_no ?? "").toLowerCase().includes(q),
      );
    }
    const owed = (p: PupilRow) => {
      const inv = invoiceByPupil.get(p.id);
      return inv ? outstanding(koboToNaira(inv.total_kobo), koboToNaira(inv.paid_kobo)) : 0;
    };
    return [...list]
      .sort((a, b) =>
        sortBy === "name-desc"
          ? pupilName(b).localeCompare(pupilName(a))
          : sortBy === "owed-desc"
            ? owed(b) - owed(a)
            : pupilName(a).localeCompare(pupilName(b)),
      )
      .slice(0, 30);
  }, [query, pupilList, classFilter, sortBy, invoiceByPupil]);

  const selected = pupilList.find((p) => p.id === selectedId);
  const selectedInv = selected ? invoiceByPupil.get(selected.id) : undefined;
  const selectedFeeTotal = selectedInv ? koboToNaira(selectedInv.total_kobo) : 0;
  const selectedPaid = selectedInv ? koboToNaira(selectedInv.paid_kobo) : 0;

  const todaysPayments = paymentList.filter((p) => p.paid_at?.slice(0, 10) === todayIso());
  const todaysTotal = todaysPayments.reduce((s, p) => s + koboToNaira(p.amount_kobo), 0);
  const schoolOutstanding = invoiceList.reduce(
    (s, i) => s + outstanding(koboToNaira(i.total_kobo), koboToNaira(i.paid_kobo)),
    0,
  );

  const balanceAfter = selected
    ? Math.max(outstanding(selectedFeeTotal, selectedPaid) - (Number(amount) || 0), 0)
    : 0;

  async function record() {
    if (!selected || !schoolId) return;
    const amountNaira = Number(amount);
    if (!amountNaira || amountNaira <= 0) {
      toast.error("Enter the amount received.");
      return;
    }
    const owed = outstanding(selectedFeeTotal, selectedPaid);
    if (amountNaira > owed) {
      toast.error(`Amount exceeds the outstanding balance of ₦${owed.toLocaleString()}.`);
      return;
    }
    setBusy(true);
    const r = await recordManualPaymentServer({
      data: {
        schoolId,
        pupilId: selected.id,
        amountKobo: Math.round(amountNaira * 100),
        method: METHOD_CHANNELS[method] ?? "cash",
        dateReceived: date,
        reference: reference.trim() || null,
        note: notes.trim() || null,
      },
    });
    setBusy(false);
    if (r.ok) {
      toast.success("Payment recorded", {
        description: `Reference ${r.reference} — the pupil's balance has been updated.`,
      });
      setAmount("");
      setReference("");
      setNotes("");
      reloadPayments();
      reloadInvoices();
    } else {
      toast.error(r.error);
    }
  }

  return (
    <div>
      <PageHeader
        title="Record Payment"
        description="Search for a pupil and record a fee payment against their account."
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Payments recorded today" value={todaysPayments.length} tone="navy" />
        <StatCard
          label="Amount collected today"
          value={<Money value={todaysTotal} />}
          tone="emerald"
        />
        <StatCard
          label="Outstanding across school"
          value={<Money value={schoolOutstanding} />}
          tone="gold"
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.1fr_1.4fr]">
        <SectionCard
          title="Find pupil"
          description="Search by name or student ID, or narrow the list by class."
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Class</Label>
              <Select value={classFilter} onValueChange={setClassFilter}>
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All classes</SelectItem>
                  {(classes ?? []).map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Sort by</Label>
              <Select value={sortBy} onValueChange={setSortBy}>
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="name-asc">Name (A–Z)</SelectItem>
                  <SelectItem value="name-desc">Name (Z–A)</SelectItem>
                  <SelectItem value="owed-desc">Amount owed</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="relative mt-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. Chiamaka, SPL-2201"
              className="pl-9"
            />
          </div>
          {loading ? (
            <p className="mt-4 text-sm text-muted-foreground">Loading pupils…</p>
          ) : query.trim() === "" && classFilter === "all" ? (
            <p className="mt-4 text-sm text-muted-foreground">
              Start typing or pick a class to find a pupil.
            </p>
          ) : results.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                icon={Users}
                title="No pupils found"
                description="Try a different name or student ID."
              />
            </div>
          ) : (
            <ul className="mt-4 space-y-1.5">
              {results.map((p) => {
                const inv = invoiceByPupil.get(p.id);
                const className = p.class_id ? (classNameById.get(p.class_id) ?? "—") : "—";
                const owed = inv
                  ? outstanding(koboToNaira(inv.total_kobo), koboToNaira(inv.paid_kobo))
                  : 0;
                return (
                  <li key={p.id}>
                    <button
                      onClick={() => {
                        setSelectedId(p.id);
                        setAmount("");
                        setReference("");
                        setNotes("");
                        setDate(todayIso());
                        setMethod("Cash");
                      }}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors",
                        selectedId === p.id
                          ? "border-gold bg-gold-soft"
                          : "border-hairline hover:bg-secondary/60",
                      )}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{pupilName(p)}</p>
                        <p className="numeric mt-0.5 text-xs text-muted-foreground">
                          {p.admission_no ?? "—"} · {className}
                        </p>
                      </div>
                      <Money value={owed} className="shrink-0 text-sm text-gold" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </SectionCard>

        <SectionCard
          title="Payment entry"
          description={selected ? `${pupilName(selected)}` : "Select a pupil to begin."}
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
                    <Select value={method} onValueChange={setMethod}>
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
                <Button onClick={record} disabled={busy} className="w-full">
                  {busy ? "Recording…" : "Record payment"}
                </Button>
              </div>
              <div className="rounded-xl border border-hairline bg-secondary/40 p-4">
                <h3 className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">
                  Summary
                </h3>
                <dl className="mt-3 space-y-2.5 text-sm">
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">Fee total</dt>
                    <dd>
                      <Money value={selectedFeeTotal} />
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">Paid to date</dt>
                    <dd>
                      <Money value={selectedPaid} />
                    </dd>
                  </div>
                  <div className="flex items-center justify-between border-t border-hairline pt-2.5">
                    <dt className="text-muted-foreground">Outstanding</dt>
                    <dd className="text-gold">
                      <Money value={outstanding(selectedFeeTotal, selectedPaid)} />
                    </dd>
                  </div>
                  <div className="flex items-center justify-between border-t border-hairline pt-2.5">
                    <dt className="text-muted-foreground">Balance after payment</dt>
                    <dd className="text-emerald">
                      <Money value={balanceAfter} />
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          )}
        </SectionCard>
      </div>

      <div className="mt-6">
        <SectionCard title="Recent payments" description="Payments recorded in the system.">
          {paymentList.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title="No payments recorded yet"
              description="Payments will appear here with a receipt number."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-hairline text-left text-xs uppercase tracking-[0.08em] text-muted-foreground">
                    <th className="py-2 pr-4">Reference</th>
                    <th className="py-2 pr-4">Method</th>
                    <th className="py-2 pr-4">Date</th>
                    <th className="py-2 pr-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {paymentList.slice(0, 20).map((r) => (
                    <tr key={r.id} className="border-b border-hairline last:border-0">
                      <td className="numeric py-2.5 pr-4">{r.reference ?? "—"}</td>
                      <td className="py-2.5 pr-4">
                        {CHANNEL_LABELS[r.channel ?? ""] ?? r.channel ?? "—"}
                      </td>
                      <td className="numeric py-2.5 pr-4">
                        {r.paid_at ? formatDate(r.paid_at.slice(0, 10)) : "—"}
                      </td>
                      <td className="py-2.5 pr-4 text-right">
                        <Money value={koboToNaira(r.amount_kobo)} className="text-emerald" />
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
