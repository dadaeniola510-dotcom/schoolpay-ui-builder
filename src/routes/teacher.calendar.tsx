import { createFileRoute, useSearch } from "@tanstack/react-router";
import { useState } from "react";

import { EmptyState, Mono, Notice, PageHeader, Panel } from "@/components/teacher/Shell";
import { useAuth } from "@/lib/auth-context";
import { useCalendarEvents } from "@/lib/supabase-data";
import { formatDate } from "@/lib/dashboard-utils";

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

  const grouped = (events ?? []).reduce<Record<string, typeof events>>((acc, e) => {
    const month = new Date(e.starts_at).toLocaleDateString("en-GB", {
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
        <div className="mt-6 space-y-6">
          {Object.entries(grouped).map(([month, monthEvents]) => (
            <Panel key={month} title={month} hint={`${monthEvents!.length} events`}>
              <ul className="divide-y divide-hairline">
                {monthEvents!.map((e) => (
                  <li
                    key={e.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 transition-colors hover:bg-parchment/50"
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-24 shrink-0">
                        <Mono className="text-xs text-slate-muted">{formatDate(e.starts_at.slice(0, 10))}</Mono>
                      </div>
                      <p className="text-sm text-ink-navy">{e.title}</p>
                    </div>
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
