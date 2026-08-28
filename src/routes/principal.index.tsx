import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Users,
  Wallet,
  ClipboardList,
  ShieldQuestion,
  GraduationCap,
  ListChecks,
  ArrowRight,
} from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { StatCard, SectionCard, Money } from "@/components/dashboard/primitives";
import {
  PUPILS,
  ACTIVE_TEACHERS,
  PENDING_TEACHERS,
  PENDING_FINANCE_STAFF,
  REPORT_CARDS,
  FEE_OVERRIDE_REQUESTS,
  NEEDS_ATTENTION,
  SCHOOL,
  outstanding,
} from "@/lib/mock/principal";

export const Route = createFileRoute("/principal/")({
  head: () => ({
    meta: [
      { title: "Principal Overview — SchoolPay Lite" },
      { name: "description", content: "School-wide snapshot of pupils, staff, fees and approvals." },
      { property: "og:title", content: "Principal Overview — SchoolPay Lite" },
      { property: "og:description", content: "School-wide snapshot of pupils, staff, fees and approvals." },
    ],
  }),
  component: PrincipalOverview,
});

const quickActions = [
  { label: "Review teacher approvals", to: "/principal/teachers", icon: Users },
  { label: "Decide fee overrides", to: "/principal/fee-overrides", icon: ShieldQuestion },
  { label: "Build fee structures", to: "/principal/fee-structures", icon: ListChecks },
  { label: "Publish report cards", to: "/principal/report-cards", icon: ClipboardList },
];

function PrincipalOverview() {
  const totalFees = PUPILS.reduce((s, p) => s + p.feeTotal, 0);
  const totalPaid = PUPILS.reduce((s, p) => s + p.paid, 0);
  const totalOutstanding = PUPILS.reduce((s, p) => s + outstanding(p), 0);
  const pendingApprovals = PENDING_TEACHERS.length + PENDING_FINANCE_STAFF.length;
  const draftReportCards = REPORT_CARDS.filter((r) => !r.published).length;

  return (
    <div>
      <PageHeader
        title={`Welcome back, ${SCHOOL.principal.split(" ")[1] ?? SCHOOL.principal}`}
        description={`${SCHOOL.name} — school-wide snapshot for this term.`}
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard className="stagger-1" label="Pupils enrolled" value={PUPILS.length} hint="Across 9 classes" />
        <StatCard className="stagger-2" label="Active teachers" value={ACTIVE_TEACHERS.length} hint={`${PENDING_TEACHERS.length} pending approval`} />
        <StatCard className="stagger-3" label="Fees collected this term" value={<Money value={totalPaid} />} tone="emerald" hint={`of ${new Intl.NumberFormat("en-NG").format(totalFees)} expected`} />
        <StatCard className="stagger-4" label="Outstanding balance" value={<Money value={totalOutstanding} />} tone="gold" />
        <StatCard className="stagger-1" label="Report cards awaiting review" value={draftReportCards} />
        <StatCard className="stagger-2" label="Pending approvals" value={pendingApprovals} hint="Teachers + finance staff" />
      </div>

      <div className="mt-8 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <SectionCard title="Quick actions" description="Jump straight to what needs doing.">
          <div className="grid gap-3 sm:grid-cols-2">
            {quickActions.map((a) => (
              <Link
                key={a.to}
                to={a.to}
                className="card-hover flex items-center justify-between gap-3 rounded-xl border border-hairline bg-secondary/40 px-4 py-3.5 text-sm font-medium transition-colors hover:bg-secondary/70"
              >
                <span className="flex items-center gap-2.5">
                  <a.icon className="size-4 text-gold" />
                  {a.label}
                </span>
                <ArrowRight className="size-4 text-muted-foreground" />
              </Link>
            ))}
          </div>
        </SectionCard>

        <SectionCard title="Needs your attention" description="Items that require a decision.">
          <ul className="space-y-2.5">
            {NEEDS_ATTENTION.map((n) => (
              <li key={n.id}>
                <Link
                  to={n.to}
                  className="flex items-center justify-between gap-2 rounded-lg border border-hairline px-3 py-2.5 text-sm hover:bg-secondary/50"
                >
                  <span>{n.label}</span>
                  <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        </SectionCard>
      </div>
    </div>
  );
}
