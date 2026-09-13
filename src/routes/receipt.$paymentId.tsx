import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, Printer } from "lucide-react";

import { getSupabase } from "@/lib/supabase";
import { formatNaira } from "@/lib/parent-mock";
import { VerifiedBadge } from "@/components/brand/VerifiedBadge";
import { Button } from "@/components/ui/button";
import type { PaymentRow, PupilRow, SchoolRow, ClassRow } from "@/lib/supabase-data";

export const Route = createFileRoute("/receipt/$paymentId")({
  head: () => ({
    meta: [
      { title: "Payment Receipt — SchoolPay Lite" },
      { name: "description", content: "Official payment receipt issued by SchoolPay Lite." },
    ],
  }),
  component: ReceiptPage,
});

type ReceiptData = {
  payment: PaymentRow;
  pupil: PupilRow | null;
  school: SchoolRow | null;
  className: string | null;
  feeCreditKobo: number | null;
};

function ReceiptPage() {
  const { paymentId } = Route.useParams();
  const [data, setData] = useState<ReceiptData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) {
      setError("Database is not configured.");
      setLoading(false);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        // Fetch the payment record
        const { data: payment, error: payErr } = await sb
          .from("payments")
          .select("*")
          .eq("id", paymentId)
          .maybeSingle();
        if (payErr) throw payErr;
        if (!payment) {
          setError("Receipt not found.");
          setLoading(false);
          return;
        }

        const paymentRow = payment as PaymentRow;

        // Fetch pupil + school + class in parallel
        const pupilPromise = paymentRow.pupil_id
          ? sb.from("pupils").select("*").eq("id", paymentRow.pupil_id).maybeSingle()
          : Promise.resolve({ data: null });

        const schoolPromise = paymentRow.school_id
          ? sb.from("schools").select("*").eq("id", paymentRow.school_id).maybeSingle()
          : Promise.resolve({ data: null });

        const [pupilRes, schoolRes] = await Promise.all([pupilPromise, schoolPromise]);

        const pupil = (pupilRes as any).data as PupilRow | null;
        const school = (schoolRes as any).data as SchoolRow | null;

        let className: string | null = null;
        if (pupil?.class_id) {
          const { data: classRow } = await sb
            .from("classes")
            .select("name")
            .eq("id", pupil.class_id)
            .maybeSingle();
          className = (classRow as ClassRow | null)?.name ?? null;
        }

        // Fee credit created by this payment (overpayment), if any.
        let feeCreditKobo: number | null = null;
        const { data: creditRow } = await sb
          .from("fee_credits")
          .select("original_amount_kobo")
          .eq("source_payment_id", paymentId)
          .maybeSingle();
        if (creditRow) feeCreditKobo = (creditRow as any).original_amount_kobo;

        if (!cancelled) {
          setData({ payment: paymentRow, pupil, school, className, feeCreditKobo });
          setLoading(false);
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.message ?? "Could not load receipt.");
          setLoading(false);
        }
      }
    })();

    return () => { cancelled = true; };
  }, [paymentId]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-parchment">
        <p className="text-sm text-slate">Loading receipt…</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-parchment">
        <div className="text-center">
          <p className="text-sm text-slate">{error ?? "Receipt not found."}</p>
          <Button asChild variant="outline" className="mt-4 rounded-xl">
            <Link to="/parent">Back to dashboard</Link>
          </Button>
        </div>
      </div>
    );
  }

  const { payment, pupil, school, className, feeCreditKobo } = data;
  const pupilName = pupil
    ? `${pupil.first_name ?? ""} ${pupil.last_name ?? ""}`.trim()
    : "—";
  const admissionNo = pupil?.admission_no ?? "—";
  const amountNaira = payment.amount_kobo / 100;
  const dateStr = payment.paid_at
    ? new Date(payment.paid_at).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      })
    : "—";
  const timeStr = payment.paid_at
    ? new Date(payment.paid_at).toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";
  const method = payment.channel === "bank_transfer"
    ? "Bank Transfer"
    : payment.channel === "ussd"
      ? "USSD"
      : "Card";

  return (
    <div className="min-h-screen bg-parchment py-6 print:bg-white print:py-0">
      <div className="mx-auto max-w-2xl px-4">
        {/* Back + print buttons — hidden when printing */}
        <div className="mb-4 flex items-center justify-between print:hidden">
          <Button asChild variant="outline" size="sm" className="rounded-xl border-slate/30 text-navy">
            <Link to="/parent/fees">
              <ArrowLeft className="mr-1.5 h-4 w-4" /> Back
            </Link>
          </Button>
          <Button
            size="sm"
            className="rounded-xl bg-navy text-parchment hover:bg-navy-soft"
            onClick={() => window.print()}
          >
            <Printer className="mr-1.5 h-4 w-4" /> Print / Save PDF
          </Button>
        </div>

        {/* Receipt body */}
        <div className="overflow-hidden rounded-2xl border border-slate/20 bg-white card-elevate print:border-0 print:shadow-none">
          {/* Header with school branding */}
          <div className="flex items-center gap-4 bg-navy px-6 py-5 print:bg-navy">
            <VerifiedBadge size={44} tone="gold" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-lg text-parchment">
                {school?.name ?? "School"}
              </p>
              <p className="text-xs text-parchment/70">
                {school?.address ?? "Nigeria"}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs uppercase tracking-[0.15em] text-brass">Payment Receipt</p>
              <p className="mt-0.5 font-mono text-[0.65rem] text-parchment/60">
                {payment.reference ?? "—"}
              </p>
            </div>
          </div>

          {/* Receipt details */}
          <dl className="divide-y divide-slate/12 px-6 py-2 text-sm">
            {[
              ["Receipt no.", payment.reference ?? "—"],
              ["Pupil name", pupilName],
              ["Student ID", admissionNo],
              ["Class", className ?? "—"],
              ["Payment method", method],
              ["Amount paid", formatNaira(amountNaira)],
              ["Date paid", dateStr],
              ["Time", timeStr],
              ["Status", payment.status === "success" ? "Successful" : payment.status],
              ...(feeCreditKobo
                ? ([["Fee credit created", formatNaira(feeCreditKobo / 100)]] as [string, string][])
                : []),
            ].map(([label, value]) => (
              <div key={label} className="flex items-center justify-between gap-3 py-3">
                <dt className="text-slate">{label}</dt>
                <dd className="text-right font-mono text-navy">{value}</dd>
              </div>
            ))}
          </dl>

          {/* Amount in words */}
          <div className="border-t border-slate/12 px-6 py-4">
            <p className="text-xs uppercase tracking-wide text-slate">Amount in words</p>
            <p className="mt-1 text-sm font-medium text-navy">
              {numberToWords(Math.round(amountNaira))} Naira Only
            </p>
          </div>

          {/* Stamp / footer */}
          <div className="flex items-center justify-between gap-4 bg-parchment px-6 py-4 print:bg-parchment/50">
            <div className="flex items-center gap-2">
              <div className="grid h-12 w-12 place-items-center rounded-full border-2 border-brass/40">
                <VerifiedBadge size={28} tone="gold" />
              </div>
              <div>
                <p className="text-xs font-semibold text-navy">Verified by SchoolPay Lite</p>
                <p className="text-[0.65rem] text-slate">
                  This receipt was electronically generated and verified.
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[0.65rem] text-slate">Generated on</p>
              <p className="font-mono text-xs text-navy">
                {new Date().toLocaleDateString("en-GB", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })}
              </p>
            </div>
          </div>
        </div>

        <p className="mt-4 text-center text-xs text-slate print:mt-2">
          This is an official receipt from {school?.name ?? "the school"}. For queries, contact the school administration.
        </p>
      </div>
    </div>
  );
}

/** Converts a number to words (simplified for Naira amounts). */
function numberToWords(n: number): string {
  if (n === 0) return "Zero";
  const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
    "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

  function twoDigits(num: number): string {
    if (num < 20) return ones[num] ?? "";
    return `${tens[Math.floor(num / 10)]}${num % 10 ? " " + ones[num % 10] : ""}`;
  }

  function threeDigits(num: number): string {
    const h = Math.floor(num / 100);
    const r = num % 100;
    let str = "";
    if (h > 0) str += `${ones[h]} Hundred`;
    if (r > 0) str += `${h > 0 ? " and " : ""}${twoDigits(r)}`;
    return str;
  }

  let words = "";
  const millions = Math.floor(n / 1_000_000);
  const thousands = Math.floor((n % 1_000_000) / 1000);
  const remainder = n % 1000;

  if (millions > 0) words += `${threeDigits(millions)} Million`;
  if (thousands > 0) words += `${millions > 0 ? " " : ""}${threeDigits(thousands)} Thousand`;
  if (remainder > 0) words += `${(millions > 0 || thousands > 0) ? " " : ""}${threeDigits(remainder)}`;

  return words.trim();
}
