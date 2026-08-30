import { createFileRoute } from "@tanstack/react-router";

import { EmptyState, Mono, Notice, PageHeader, Panel } from "@/components/teacher/Shell";
import { calendarEvents, formatDate } from "@/lib/teacher-mock";

export const Route = createFileRoute("/teacher/calendar")({
  head: () => ({
    meta: [
      { title: "School Calendar — SchoolPay Lite" },
      { name: "description", content: "Term dates, tests, activities and holidays for the school." },
      { property: "og:title", content: "School Calendar — SchoolPay Lite" },
      {
        property: "og:description",
        content: "Term dates, tests, activities and holidays for the school.",
      },
    ],
  }),
  component: CalendarPage,
});

function CalendarPage() {
  const grouped = calendarEvents.reduce<Record<string, typeof calendarEvents>>((acc, e) => {
    const month = new Date(`${e.date}T00:00:00`).toLocaleDateString("en-GB", {
      month: "long",
      year: "numeric",
    });
    acc[month] = [...(acc[month] ?? []), e];
    return acc;
  }, {});

  return (
    <>
      <PageHeader
        title="School calendar"
        description="Published by the school office. View only — contact the office for changes."
      />

      <Notice>This calendar is maintained centrally, so entries here cannot be edited.</Notice>

      {calendarEvents.length === 0 ? (
        <Panel title="Upcoming" className="mt-6">
          <EmptyState
            title="No events published yet"
            body="Term dates and activities will appear here as soon as the office publishes them."
          />
        </Panel>
      ) : (
        <div className="mt-6 space-y-6">
          {Object.entries(grouped).map(([month, events]) => (
            <Panel key={month} title={month} hint={`${events.length} events`}>
              <ul className="divide-y divide-hairline">
                {events.map((e) => (
                  <li
                    key={e.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 transition-colors hover:bg-parchment/50"
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-24 shrink-0">
                        <Mono className="text-xs text-slate-muted">{formatDate(e.date)}</Mono>
                      </div>
                      <p className="text-sm text-ink-navy">{e.title}</p>
                    </div>
                    <span className="rounded-full border border-hairline bg-parchment px-3 py-1 text-[11px] text-slate-muted">
                      {e.type}
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          ))}
        </div>
      )}
    </>
  );
}
