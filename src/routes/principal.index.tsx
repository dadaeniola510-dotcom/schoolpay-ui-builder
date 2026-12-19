import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Users,
  ShieldQuestion,
  ListChecks,
  ClipboardList,
  ArrowRight,
} from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { StatCard, SectionCard, Money } from "@/components/dashboard/primitives";
import { useAuth } from "@/lib/auth-context";
import { IAlsoTeach } from "@/components/principal/IAlsoTeach";
import {
  useSchool,
  useSchoolPupils,
  useSchoolStaff,
  useReportCards,
  useFeeOverrides,
  useInvoices,
} from "@/lib/supabase-data";
import { koboToNaira, outstanding } from "@/lib/dashboard-utils";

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
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: school } = useSchool(schoolId);
  const { data: pupils } = useSchoolPupils(schoolId);
  const { data: teachers } = useSchoolStaff(schoolId, "teacher");
  const { data: reportCards } = useReportCards(schoolId);
  const { data: feeOverrides } = useFeeOverrides(schoolId);
  const { data: invoices } = useInvoices(schoolId);

  const pupilList = pupils ?? [];
  const teacherList = teachers ?? [];
  const invoiceList = invoices ?? [];

  const totalFees = invoiceList.reduce((s, i) => s + koboToNaira(i.total_kobo), 0);
  const totalPaid = invoiceList.reduce((s, i) => s + koboToNaira(i.paid_kobo), 0);
  const totalOutstanding = invoiceList.reduce(
    (s, i) => s + outstanding(koboToNaira(i.total_kobo), koboToNaira(i.paid_kobo)),
    0,
  );
  const draftReportCards = (reportCards ?? []).filter((r) => !r.published).length;
  const pendingOverrides = (feeOverrides ?? []).length;

  const attentionItems = [
    ...(pendingOverrides > 0 ? [{ id: "o1", label: `${pendingOverrides} fee override request(s) awaiting your decision`, to: "/principal/fee-overrides" }] : []),
    ...(draftReportCards > 0 ? [{ id: "o2", label: `${draftReportCards} report card(s) in draft, ready for your review`, to: "/principal/report-cards" }] : []),
  ];

  return (
    <div>
      <PageHeader
        title={`Welcome back, ${session?.name ?? ""}`}
        description={`${school?.name ?? "School"} — school-wide snapshot for this term.`}
      />
      <div className="mb-6"><IAlsoTeach /></div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard className="stagger-1" label="Pupils enrolled" value={pupilList.length} />
        <StatCard className="stagger-2" label="Active teachers" value={teacherList.length} />
        <StatCard className="stagger-3" label="Fees collected" value={<Money value={totalPaid} />} tone="emerald" hint={`of ${new Intl.NumberFormat("en-NG").format(totalFees)} expected`} />
        <StatCard className="stagger-4" label="Outstanding balance" value={<Money value={totalOutstanding} />} tone="gold" />
        <StatCard className="stagger-1" label="Report cards awaiting review" value={draftReportCards} />
        <StatCard className="stagger-2" label="Pending fee overrides" value={pendingOverrides} />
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
          {attentionItems.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">Nothing pending — you're all caught up.</p>
          ) : (
            <ul className="space-y-2.5">
              {attentionItems.map((n) => (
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
          )}
        </SectionCard>
      </div>
    </div>
  );
}
