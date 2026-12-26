import { createFileRoute, useSearch } from "@tanstack/react-router";
import { EventAgenda } from "@/components/calendar/EventViews";

import { EmptyState, Notice, PageHeader, Panel } from "@/components/teacher/Shell";
import { useAuth } from "@/lib/auth-context";
import { useCalendarEvents } from "@/lib/supabase-data";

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
  const { session } = useAuth();
  const { data: events, loading } = useCalendarEvents(session?.schoolId ?? null);

  return (
    <>
      <PageHeader
        title="School calendar"
        description="Published by the school office. View only — contact the office for changes."
      />

      <Notice>This calendar is set by the school office, so it can only be viewed here.</Notice>

      {loading ? (
        <Panel title="Upcoming" className="mt-6">
          <p className="py-6 text-sm text-slate-muted">Loading events…</p>
        </Panel>
      ) : !events || events.length === 0 ? (
        <Panel title="Upcoming" className="mt-6">
          <EmptyState
            title="No events published yet"
            body="Term dates and activities will appear here as soon as the office publishes them."
          />
        </Panel>
      ) : (
        <div className="mt-6">
          <EventAgenda events={events} />
        </div>
      )}
    </>
  );
}
