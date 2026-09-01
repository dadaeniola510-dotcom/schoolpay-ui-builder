import { createFileRoute, Link } from "@tanstack/react-router";

import { EmptyState, Mono, PageHeader, Panel } from "@/components/teacher/Shell";
import { useAuth } from "@/lib/auth-context";
import { useClasses, useSchoolPupils } from "@/lib/supabase-data";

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
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: classes, loading } = useClasses(schoolId);
  const { data: pupils } = useSchoolPupils(schoolId);

  const classList = classes ?? [];
  const pupilList = pupils ?? [];

  // Compute isClassTeacher inline instead of calling useTeacherFlags,
  // which would fire duplicate useClasses + useSchoolHouses queries
  // (the layout already fetches these via its own useTeacherFlags call).
  const isClassTeacher = classList.some((c) => c.teacher_id === session?.userId);

  // Classes where this teacher is assigned as class teacher or teaches
  const myClasses = classList;
  const totalPupils = pupilList.length;

  return (
    <>
      <PageHeader
        title="My classes & subjects"
        description="Everything assigned to you for this term. Tap a card to start marking scores for that class."
      />

      <div className="mb-8 grid gap-4 sm:grid-cols-3">
        {[
          { label: "Classes", value: myClasses.length },
          { label: "Pupils taught", value: totalPupils },
          {
            label: "Class teacher of",
            value: isClassTeacher
              ? myClasses.filter((c) => c.teacher_id === session?.userId).map((c) => c.name).join(", ") || "—"
              : "—",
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

      {loading ? (
        <Panel title="Classes">
          <p className="py-6 text-sm text-slate-muted">Loading…</p>
        </Panel>
      ) : myClasses.length === 0 ? (
        <Panel title="Assignments">
          <EmptyState
            title="No classes assigned yet"
            body="Once the principal assigns you a class, it will appear here."
          />
        </Panel>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {myClasses.map((c) => {
            const count = pupilList.filter((p) => p.class_id === c.id).length;
            const isClassTeacher = c.teacher_id === session?.userId;
            return (
              <Link
                key={c.id}
                to="/teacher/scores"
                className="group rounded-2xl border border-hairline bg-pure-white p-6 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-raised"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-display text-xl text-ink-navy">{c.name}</p>
                    <p className="mt-1 text-sm text-slate-muted">{c.level ?? "—"}</p>
                  </div>
                  {isClassTeacher ? (
                    <span className="rounded-full bg-brass/15 px-3 py-1 text-[11px] font-medium text-ink-navy">
                      Class Teacher
                    </span>
                  ) : null}
                </div>
                <dl className="mt-6 flex gap-8 border-t border-hairline pt-4 text-xs text-slate-muted">
                  <div>
                    <dt>Pupils</dt>
                    <dd className="mt-1">
                      <Mono className="text-base text-ink-navy">{count}</Mono>
                    </dd>
                  </div>
                </dl>
                <p className="mt-4 text-xs text-brass opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                  Enter scores for this class →
                </p>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
