import { createFileRoute, Link } from "@tanstack/react-router";

import { EmptyState, Mono, PageHeader, Panel } from "@/components/teacher/Shell";
import { assignments, useMockFlags } from "@/lib/teacher-mock";

export const Route = createFileRoute("/teacher/")({
  head: () => ({
    meta: [
      { title: "My Classes & Subjects — SchoolPay Lite" },
      {
        name: "description",
        content: "Every class and subject assigned to you this term, with pupil counts.",
      },
      { property: "og:title", content: "My Classes & Subjects — SchoolPay Lite" },
      {
        property: "og:description",
        content: "Every class and subject assigned to you this term, with pupil counts.",
      },
    ],
  }),
  component: MyClasses,
});

function MyClasses() {
  const flags = useMockFlags();
  const totalPupils = assignments.reduce((sum, a) => sum + a.pupils, 0);

  return (
    <>
      <PageHeader
        title="My classes & subjects"
        description="Everything assigned to you for this term. Tap a card to start marking scores for that pair."
      />

      <div className="mb-8 grid gap-4 sm:grid-cols-3">
        {[
          { label: "Assigned pairs", value: assignments.length },
          { label: "Pupils taught", value: totalPupils },
          {
            label: "Class teacher of",
            value: flags.isClassTeacher ? "Primary 5A" : "—",
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl border border-hairline bg-pure-white p-5 shadow-card"
          >
            <p className="text-xs uppercase tracking-[0.12em] text-slate-muted">{stat.label}</p>
            <p className="font-numeric mt-2 text-2xl text-ink-navy">{stat.value}</p>
          </div>
        ))}
      </div>

      {assignments.length === 0 ? (
        <Panel title="Assignments">
          <EmptyState
            title="No classes assigned yet"
            body="Once the principal assigns you a class and subject, it will appear here."
          />
        </Panel>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {assignments.map((a) => (
            <Link
              key={a.id}
              to="/teacher/scores"
              className="group rounded-2xl border border-hairline bg-pure-white p-6 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-raised"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-display text-xl text-ink-navy">{a.subject}</p>
                  <p className="mt-1 text-sm text-slate-muted">{a.className}</p>
                </div>
                {a.isClassTeacher && flags.isClassTeacher ? (
                  <span className="rounded-full bg-brass/15 px-3 py-1 text-[11px] font-medium text-ink-navy">
                    Class Teacher
                  </span>
                ) : null}
              </div>
              <dl className="mt-6 flex gap-8 border-t border-hairline pt-4 text-xs text-slate-muted">
                <div>
                  <dt>Pupils</dt>
                  <dd className="mt-1">
                    <Mono className="text-base text-ink-navy">{a.pupils}</Mono>
                  </dd>
                </div>
                <div>
                  <dt>Periods / week</dt>
                  <dd className="mt-1">
                    <Mono className="text-base text-ink-navy">{a.periodsPerWeek}</Mono>
                  </dd>
                </div>
              </dl>
              <p className="mt-4 text-xs text-brass opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                Enter scores for this pair →
              </p>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
