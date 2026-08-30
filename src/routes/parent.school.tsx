import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Shield } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useParent } from "@/components/parent/context";
import { EmptyState, Reveal, SectionHeading, StatusPill } from "@/components/parent/primitives";
import { houseLeaderboard } from "@/lib/parent-mock";
import { cn } from "@/lib/utils";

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
  const [houseEnabled, setHouseEnabled] = useState(child.houseSystemEnabled);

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
              <p className="text-xs text-slate">Mock school setting — toggle to preview both states.</p>
            </div>
            <Switch checked={houseEnabled} onCheckedChange={setHouseEnabled} className="shrink-0" />
          </div>

          {!houseEnabled ? (
            <EmptyState
              title="House system is off"
              body="This school has not turned on houses. When they do, your child's house and the leaderboard appear here."
            />
          ) : (
            <Reveal>
              <div className="space-y-4">
                <div className="rounded-2xl bg-navy p-5 text-parchment card-elevate">
                  <p className="text-xs uppercase tracking-[0.18em] text-parchment/60">
                    {child.name.split(" ")[0]}'s house
                  </p>
                  <p className="mt-1 font-display text-2xl">{child.house?.name ?? "Kano House"}</p>
                  <p className="mt-1 font-mono text-sm text-brass">
                    {(child.house?.points ?? 1840).toLocaleString("en-NG")} points · rank{" "}
                    {child.house?.rank ?? 1}
                  </p>
                </div>
                <div className="overflow-hidden rounded-2xl border border-slate/15 bg-white card-elevate">
                  <ul className="divide-y divide-slate/12">
                    {houseLeaderboard.map((h) => (
                      <li
                        key={h.name}
                        className={cn(
                          "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3.5",
                          h.name === child.house?.name && "bg-brass/10",
                        )}
                      >
                        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-parchment font-mono text-xs text-navy">
                          {h.rank}
                        </span>
                        <span className="truncate text-sm font-medium text-navy">{h.name}</span>
                        <span className="font-mono text-sm text-slate">
                          {h.points.toLocaleString("en-NG")}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </Reveal>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
