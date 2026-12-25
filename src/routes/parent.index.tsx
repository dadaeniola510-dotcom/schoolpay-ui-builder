import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, CalendarCheck, GraduationCap, Receipt as ReceiptIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useParent } from "@/components/parent/context";
import { PaymentFlow } from "@/components/parent/payment-flow";
import {
  CountUp,
  EmptyState,
  Reveal,
  SectionHeading,
  StatusPill,
} from "@/components/parent/primitives";
import { formatNaira } from "@/lib/parent-mock";

export const Route = createFileRoute("/parent/")({
  head: () => ({
    meta: [
      { title: "Overview — SchoolPay Lite Parent" },
      {
        name: "description",
        content: "See your child's fee balance, recent payments, attendance and results at a glance.",
      },
      { property: "og:title", content: "Overview — SchoolPay Lite Parent" },
      {
        property: "og:description",
        content: "See your child's fee balance, recent payments, attendance and results at a glance.",
      },
    ],
  }),
  component: ParentOverview,
});

function ParentOverview() {
  const { activeChild: child, paidFor } = useParent();
  const [payOpen, setPayOpen] = useState(false);
  const paid = paidFor(child);
  const outstanding = Math.max(0, child.fees.termTotal - paid);
  const percent = Math.round((paid / child.fees.termTotal) * 100);
  const latestReport = child.reportCards[0];
  const lastPayment = child.payments[0];
  const lastAttendance = child.attendance[0];

  return (
    <div className="mx-auto w-full max-w-5xl space-y-8">
      <section className="rounded-2xl bg-navy p-5 text-parchment card-elevate sm:p-7">
        <p className="text-xs uppercase tracking-[0.18em] text-parchment/60">
          First Term 2026/27 · due {child.fees.dueDate}
        </p>
        <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4 sm:flex sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm text-parchment/70">Outstanding balance</p>
            <CountUp
              value={outstanding}
              format={formatNaira}
              className="block text-3xl leading-tight text-parchment sm:text-5xl"
            />
          </div>
          <StatusPill
            label={outstanding === 0 ? "Fully paid" : `${percent}% paid`}
            tone={outstanding === 0 ? "good" : "gold"}
          />
        </div>

        <Progress value={percent} className="mt-5 h-2 bg-parchment/15" />
        <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs text-parchment/70">
          <span>
            Paid <span className="font-mono text-parchment">{formatNaira(paid)}</span>
          </span>
          <span>
            Term total <span className="font-mono text-parchment">{formatNaira(child.fees.termTotal)}</span>
          </span>
        </div>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <Button
            className="h-12 rounded-xl bg-brass px-8 text-navy hover:bg-brass/90 disabled:opacity-60 sm:w-auto"
            disabled={outstanding === 0}
            onClick={() => setPayOpen(true)}
          >
            {outstanding === 0 ? "Nothing to pay" : "Pay now"}
          </Button>
          <Button
            asChild
            variant="outline"
            className="h-12 rounded-xl border-parchment/25 bg-transparent text-parchment hover:bg-parchment/10 hover:text-parchment"
          >
            <Link to="/parent/fees">See fee breakdown</Link>
          </Button>
        </div>
        <p className="mt-3 text-xs text-parchment/55">
          {child.fees.minimumPaymentPercent >= 100
            ? "Full payment required for this class."
            : `Part payment allowed from ${child.fees.minimumPaymentPercent}% of the term total.`}
        </p>
      </section>

      <Reveal>
        <div className="grid gap-4 sm:grid-cols-3">
          <QuickCard
            icon={<CalendarCheck className="h-4 w-4" />}
            label="Attendance this term"
            value={child.attendanceTerm ? `${child.attendanceTerm.present}/${child.attendanceTerm.total} days` : `${child.attendance.filter((d) => d.status === "Present" || d.status === "Late").length}/${child.attendance.length} days`}
            to="/parent/school"
          />
          <QuickCard
            icon={<GraduationCap className="h-4 w-4" />}
            label="Latest report card"
            value={latestReport ? `${latestReport.term} · ${latestReport.average}%` : "Not published"}
            to="/parent/reports"
          />
          {lastPayment && lastPayment.status === "Successful" ? (
            <Link
              to="/receipt/$paymentId"
              params={{ paymentId: lastPayment.id }}
              className="block rounded-2xl border border-slate/15 bg-white p-4 transition-shadow card-elevate hover:shadow-lg"
            >
              <span className="flex items-center gap-2 text-xs uppercase tracking-wide text-slate">
                <span className="text-brass"><ReceiptIcon className="h-4 w-4" /></span>
                Last payment
              </span>
              <span className="mt-2 block font-mono text-lg text-navy">{formatNaira(lastPayment.amount)}</span>
              <span className="mt-1 block text-xs text-brass">View receipt →</span>
            </Link>
          ) : (
            <QuickCard
              icon={<ReceiptIcon className="h-4 w-4" />}
              label="Last payment"
              value={lastPayment ? formatNaira(lastPayment.amount) : "No payments yet"}
              to="/parent/fees"
            />
          )}
        </div>
      </Reveal>

      <Reveal delay={80}>
        <section className="space-y-4">
          <SectionHeading
            title="Recent activity"
            subtitle="Payments, attendance and results as the school records them."
          />
          <div className="overflow-hidden rounded-2xl border border-slate/15 bg-white card-elevate">
            {child.payments.length === 0 && child.attendance.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title="Nothing here yet"
                  body="Once the school records a payment, attendance mark or result, it appears in this feed."
                />
              </div>
            ) : (
              <ul className="divide-y divide-slate/12">
                {child.payments.slice(0, 2).map((p) => (
                  <ActivityRow
                    key={p.id}
                    title={p.description}
                    meta={`${p.date} · ${p.method} · ${p.reference}`}
                    right={formatNaira(p.amount)}
                    tone="good"
                  />
                ))}
                {lastAttendance ? (
                  <ActivityRow
                    title={`Marked ${lastAttendance.status.toLowerCase()}`}
                    meta={`${lastAttendance.date}${lastAttendance.note ? ` · ${lastAttendance.note}` : ""}`}
                    right={lastAttendance.status}
                    tone={lastAttendance.status === "Present" ? "good" : "warn"}
                  />
                ) : null}
                {latestReport ? (
                  <ActivityRow
                    title={`${latestReport.term} report card published`}
                    meta={`${latestReport.published} · position ${latestReport.position}`}
                    right={`${latestReport.average}%`}
                    tone="neutral"
                  />
                ) : null}
              </ul>
            )}
          </div>
        </section>
      </Reveal>

      <Reveal delay={120}>
        <section className="rounded-2xl border border-slate/15 bg-white p-5 card-elevate">
          <SectionHeading
            title="Spread the fees over the term"
            subtitle="Set up a reminder-based installment schedule. Nothing is collected upfront."
            action={
              <Button asChild className="rounded-xl bg-navy text-parchment hover:bg-navy-soft">
                <Link to="/parent/plans">
                  Open payment plans <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
            }
          />
        </section>
      </Reveal>

      <PaymentFlow child={child} open={payOpen} onOpenChange={setPayOpen} />
    </div>
  );
}

function QuickCard({
  icon,
  label,
  value,
  to,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  to: "/parent/fees" | "/parent/school" | "/parent/reports";
}) {
  return (
    <Link
      to={to}
      className="block rounded-2xl border border-slate/15 bg-white p-4 transition-shadow card-elevate hover:shadow-lg"
    >
      <span className="flex items-center gap-2 text-xs uppercase tracking-wide text-slate">
        <span className="text-brass">{icon}</span>
        {label}
      </span>
      <span className="mt-2 block font-mono text-lg text-navy">{value}</span>
    </Link>
  );
}

function ActivityRow({
  title,
  meta,
  right,
  tone,
}: {
  title: string;
  meta: string;
  right: string;
  tone: "good" | "warn" | "neutral";
}) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3.5">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-navy">{title}</p>
        <p className="truncate font-mono text-xs text-slate">{meta}</p>
      </div>
      <StatusPill label={right} tone={tone} />
    </li>
  );
}
