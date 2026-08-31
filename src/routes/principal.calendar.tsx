import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { CalendarDays, List, LayoutGrid, Plus, Pencil, Trash2 } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, Pill } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth-context";
import { useCalendarEvents, type CalendarEventRow } from "@/lib/supabase-data";
import { formatDate } from "@/lib/dashboard-utils";

export const Route = createFileRoute("/principal/calendar")({
  head: () => ({
    meta: [
      { title: "School Calendar — SchoolPay Lite" },
      { name: "description", content: "Plan and manage the school's term calendar of events." },
      { property: "og:title", content: "School Calendar — SchoolPay Lite" },
      { property: "og:description", content: "Plan and manage the school's term calendar of events." },
    ],
  }),
  component: CalendarPage,
});

const EVENT_TYPES = ["Holiday", "Exam", "Meeting", "Event", "Deadline"] as const;

const typeTone: Record<string, "gold" | "emerald" | "slate" | "navy" | "danger"> = {
  Holiday: "emerald",
  Exam: "danger",
  Meeting: "navy",
  Event: "gold",
  Deadline: "slate",
};

function monthLabel(y: number, m: number) {
  return new Date(y, m, 1).toLocaleDateString("en-NG", { month: "long", year: "numeric" });
}

function CalendarPage() {
  const { session } = useAuth();
  const { data: events, loading } = useCalendarEvents(session?.schoolId ?? null);
  const [view, setView] = useState<"month" | "list">("month");
  const [dialogOpen, setDialogOpen] = useState(false);

  const list = events ?? [];
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstWeekday = new Date(year, month, 1).getDay();

  const eventsByDay = useMemo(() => {
    const map = new Map<number, CalendarEventRow[]>();
    list.forEach((ev) => {
      const start = new Date(ev.starts_at);
      const end = ev.ends_at ? new Date(ev.ends_at) : start;
      if (start.getMonth() !== month && end.getMonth() !== month) return;
      const from = start.getMonth() === month ? start.getDate() : 1;
      const to = end.getMonth() === month ? end.getDate() : daysInMonth;
      for (let d = from; d <= to; d++) {
        map.set(d, [...(map.get(d) ?? []), ev]);
      }
    });
    return map;
  }, [list, month, daysInMonth]);

  const sorted = [...list].sort((a, b) => a.starts_at.localeCompare(b.starts_at));

  return (
    <div>
      <PageHeader
        title="School Calendar"
        description={`Term events for ${monthLabel(year, month)} and beyond.`}
        actions={
          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-lg border border-hairline p-0.5">
              <button onClick={() => setView("month")} className={cn("flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium", view === "month" ? "bg-navy text-navy-foreground" : "text-muted-foreground")}>
                <LayoutGrid className="size-3.5" /> Month
              </button>
              <button onClick={() => setView("list")} className={cn("flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium", view === "list" ? "bg-navy text-navy-foreground" : "text-muted-foreground")}>
                <List className="size-3.5" /> List
              </button>
            </div>
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button size="sm"><Plus className="mr-1 size-3.5" /> New event</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Create event</DialogTitle></DialogHeader>
                <p className="text-sm text-muted-foreground">Event creation will be available once the calendar form is wired to Supabase.</p>
                <DialogFooter>
                  <Button onClick={() => setDialogOpen(false)}>Close</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        }
      />

      {loading ? (
        <SectionCard title="Calendar"><p className="py-6 text-sm text-muted-foreground">Loading events…</p></SectionCard>
      ) : list.length === 0 ? (
        <SectionCard title="Calendar">
          <EmptyState icon={CalendarDays} title="No events scheduled" description="Create a new event to populate the calendar." />
        </SectionCard>
      ) : view === "month" ? (
        <SectionCard title={monthLabel(year, month)}>
          <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (<div key={d} className="py-1">{d}</div>))}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1.5">
            {Array.from({ length: firstWeekday }).map((_, i) => (<div key={`empty-${i}`} />))}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const day = i + 1;
              const dayEvents = eventsByDay.get(day) ?? [];
              return (
                <div key={day} className="min-h-[86px] rounded-lg border border-hairline p-1.5">
                  <div className="numeric text-xs text-muted-foreground">{day}</div>
                  <div className="mt-1 space-y-1">
                    {dayEvents.slice(0, 2).map((ev) => (
                      <div key={ev.id} className="block w-full truncate rounded bg-gold-soft px-1 py-0.5 text-left text-[10px] font-medium text-gold-foreground" title={ev.title}>
                        {ev.title}
                      </div>
                    ))}
                    {dayEvents.length > 2 ? <div className="text-[10px] text-muted-foreground">+{dayEvents.length - 2} more</div> : null}
                  </div>
                </div>
              );
            })}
          </div>
        </SectionCard>
      ) : (
        <SectionCard title="All events">
          <div className="space-y-2.5">
            {sorted.map((ev) => (
              <div key={ev.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-hairline px-3.5 py-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">{ev.title}</span>
                    <Pill tone="gold">{ev.description ?? "Event"}</Pill>
                  </div>
                  <div className="numeric mt-1 text-xs text-muted-foreground">
                    {formatDate(ev.starts_at.slice(0, 10))}
                    {ev.ends_at ? ` → ${formatDate(ev.ends_at.slice(0, 10))}` : ""}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      )}
    </div>
  );
}
