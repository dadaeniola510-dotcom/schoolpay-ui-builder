import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { getSupabase } from "@/lib/supabase";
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
import { CurrentTermCard } from "@/components/term/TermUi";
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

  // Pupils marked absent today (RLS limits this to the principal's own campus).
  const [absentToday, setAbsentToday] = useState<{ pupil_id: string; state: string }[]>([]);
  useEffect(() => {
    const sb = getSupabase();
    if (!sb || !schoolId) return;
    const today = new Date().toISOString().slice(0, 10);
    sb.from("attendance")
      .select("pupil_id,state")
      .eq("school_id", schoolId)
      .eq("on_date", today)
      .eq("state", "absent")
      .then(({ data }) => setAbsentToday((data as any[]) ?? []));
  }, [schoolId]);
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

  // Who owes the most: sum open invoices per pupil, biggest balance first.
  const owingByPupil = new Map<string, number>();
  for (const i of invoiceList) {
    if (!i.pupil_id) continue;
    const owed = outstanding(koboToNaira(i.total_kobo), koboToNaira(i.paid_kobo));
    if (owed > 0) owingByPupil.set(i.pupil_id, (owingByPupil.get(i.pupil_id) ?? 0) + owed);
  }
  const topOwing = [...owingByPupil.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([id, amount]) => {
      const p = pupilList.find((x) => x.id === id);
      return { id, amount, name: p ? [p.first_name, p.last_name].filter(Boolean).join(" ") : "Pupil" };
    });

  const attentionItems = [
    ...(draftReportCards > 0 ? [{ id: "o2", label: `${draftReportCards} report card(s) in draft, ready for your review`, to: "/principal/report-cards" }] : []),
  ];

  return (
    <div>
      <PageHeader
        title={`Welcome back, ${session?.name ?? ""}`}
        description={`${school?.name ?? "School"} — school-wide snapshot for this term.`}
      />
      <div className="mb-6"><IAlsoTeach /></div>
      <div className="mb-6"><CurrentTermCard /></div>
      <div className="mb-6"><SectionCard title="Absent today" description={`${absentToday.length} pupil(s) marked absent.`}>
          {absentToday.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">No absences recorded today.</p>
          ) : (
            <ul className="space-y-2">
              {absentToday.slice(0, 8).map((a) => {
                const p = pupilList.find((x) => x.id === a.pupil_id);
                return (
                  <li key={a.pupil_id} className="rounded-lg border border-hairline px-3 py-2.5 text-sm">
                    {p ? [p.first_name, p.last_name].filter(Boolean).join(" ") : "Pupil"}
                  </li>
                );
              })}
              {absentToday.length > 8 ? <li className="text-xs text-muted-foreground">+ {absentToday.length - 8} more</li> : null}
            </ul>
          )}
        </SectionCard></div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard className="stagger-1" label="Pupils enrolled" value={pupilList.length} />
        <StatCard className="stagger-2" label="Active teachers" value={teacherList.length} />
        <StatCard className="stagger-3" label="Fees collected" value={<Money value={totalPaid} />} tone="emerald" hint={`of ${new Intl.NumberFormat("en-NG").format(totalFees)} expected`} />
        <StatCard className="stagger-4" label="Outstanding balance" value={<Money value={totalOutstanding} />} tone="gold" />
        <StatCard className="stagger-1" label="Report cards awaiting review" value={draftReportCards} />
        <StatCard className="stagger-2" label="Fee overrides in place" value={pendingOverrides} />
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

        <div className="space-y-5">
        <SectionCard
          title="Who owes the most"
          description={`${owingByPupil.size} pupil(s) with an open balance.`}
        >
          {topOwing.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">No outstanding balances. 🎉</p>
          ) : (
            <>
              <ul className="space-y-2">
                {topOwing.map((o) => (
                  <li key={o.id} className="flex items-center justify-between gap-2 rounded-lg border border-hairline px-3 py-2.5 text-sm">
                    <span className="truncate">{o.name}</span>
                    <Money value={o.amount} />
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap gap-3 text-sm">
                <Link to="/principal/pupils" className="font-medium text-gold hover:underline">See everyone →</Link>
                <Link to="/principal/messages" className="font-medium text-gold hover:underline">Send reminders →</Link>
              </div>
            </>
          )}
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
    </div>
  );
}
