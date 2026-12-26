import { createFileRoute } from "@tanstack/react-router";
import { Shield } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useParent } from "@/components/parent/context";
import { EmptyState, Reveal, SectionHeading, StatusPill } from "@/components/parent/primitives";

export const Route = createFileRoute("/parent/school")({
  head: () => ({
    meta: [
      { title: "School Life — SchoolPay Lite Parent" },
      {
        name: "description",
        content: "Attendance history, homework, term calendar and house standings for your child.",
      },
      { property: "og:title", content: "School Life — SchoolPay Lite Parent" },
      {
        property: "og:description",
        content: "Attendance history, homework, term calendar and house standings for your child.",
      },
    ],
  }),
  component: SchoolPage,
});

function SchoolPage() {
  const { activeChild: child } = useParent();

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <SectionHeading
        title="School life"
        subtitle={`${child.className} · ${child.school}`}
      />

      <Tabs defaultValue="attendance" className="w-full">
        <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 rounded-xl bg-white p-1">
          {["attendance", "assignments", "calendar", "house"].map((v) => (
            <TabsTrigger
              key={v}
              value={v}
              className="flex-1 rounded-lg capitalize data-[state=active]:bg-navy data-[state=active]:text-parchment"
            >
              {v}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="attendance" className="mt-5">
          <Reveal>
            {child.attendance.length === 0 ? (
              <EmptyState
                title="No attendance recorded"
                body="Daily marks appear here as soon as the class teacher starts taking the register."
              />
            ) : (
              <div className="overflow-hidden rounded-2xl border border-slate/15 bg-white card-elevate">
                <ul className="divide-y divide-slate/12">
                  {child.attendance.map((day) => (
                    <li
                      key={day.date}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-mono text-sm text-navy">{day.date}</p>
                        {day.note ? <p className="truncate text-xs text-slate">{day.note}</p> : null}
                      </div>
                      <StatusPill
                        label={day.status}
                        tone={
                          day.status === "Present"
                            ? "good"
                            : day.status === "Absent"
                              ? "bad"
                              : "warn"
                        }
                      />
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Reveal>
        </TabsContent>

        <TabsContent value="assignments" className="mt-5">
          <Reveal>
            {child.assignments.length === 0 ? (
              <EmptyState
                title="No homework set"
                body="When subject teachers publish assignments, you'll see the task, due date and grade here."
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {child.assignments.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-2xl border border-slate/15 bg-white p-4 card-elevate"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-xs uppercase tracking-wide text-brass">{a.subject}</p>
                      <StatusPill
                        label={a.status}
                        tone={
                          a.status === "Graded" || a.status === "Submitted"
                            ? "good"
                            : a.status === "Overdue"
                              ? "bad"
                              : "warn"
                        }
                      />
                    </div>
                    <p className="mt-2 text-sm font-medium text-navy">{a.title}</p>
                    <p className="mt-1 font-mono text-xs text-slate">
                      Due {a.due}
                      {a.score ? ` · ${a.score}` : ""}
                    </p>
                    {a.detail ? <p className="mt-1.5 text-xs text-slate">{a.detail}</p> : null}
                    {a.questions ? <p className="mt-2 line-clamp-4 whitespace-pre-wrap rounded-lg bg-parchment/60 p-2.5 text-xs text-navy">{a.questions}</p> : null}
                  </div>
                ))}
              </div>
            )}
          </Reveal>
        </TabsContent>

        <TabsContent value="calendar" className="mt-5">
          <Reveal>
            {child.events.length === 0 ? (
              <EmptyState
                title="No events scheduled"
                body="Term dates, holidays and parents' meetings will show up here once the school publishes them."
              />
            ) : (
              <div className="overflow-hidden rounded-2xl border border-slate/15 bg-white card-elevate">
                <ul className="divide-y divide-slate/12">
                  {child.events.map((e) => (
                    <li
                      key={e.id}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-navy">{e.title}</p>
                        <p className="truncate font-mono text-xs text-slate">
                          {e.date} · {e.time} · {e.location}
                        </p>
                      </div>
                      <StatusPill label={e.kind} tone={e.kind === "Holiday" ? "warn" : "neutral"} />
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Reveal>
        </TabsContent>

        <TabsContent value="house" className="mt-5 space-y-4">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border border-slate/15 bg-white p-4 card-elevate">
            <div className="min-w-0">
              <p className="flex items-center gap-2 font-medium text-navy">
                <Shield className="h-4 w-4 shrink-0 text-brass" /> House system
              </p>
              <p className="text-xs text-slate">{child.houseSystemEnabled ? "Enabled by your school." : "Not enabled by your school."}</p>
            </div>
          </div>

          {!child.houseSystemEnabled ? (
            <EmptyState
              title="House system is off"
              body="This school has not turned on houses. When they do, your child's house and the leaderboard appear here."
            />
          ) : child.house ? (
            <Reveal>
              <div className="space-y-4">
                <div className="rounded-2xl bg-navy p-5 text-parchment card-elevate">
                  <p className="text-xs uppercase tracking-[0.18em] text-parchment/60">
                    {child.name.split(" ")[0]}'s house
                  </p>
                  <p className="mt-1 font-display text-2xl">{child.house.name}</p>
                  <p className="mt-1 font-mono text-sm text-brass">
                    {child.house.points.toLocaleString("en-NG")} points
                  </p>
                </div>
              </div>
            </Reveal>
          ) : (
            <EmptyState
              title="No house assigned"
              body="Your school has houses enabled but your child hasn't been assigned to one yet."
            />
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
