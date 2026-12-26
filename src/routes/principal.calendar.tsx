import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { CalendarDays, List, LayoutGrid, Plus, Loader2, ChevronLeft, ChevronRight } from "lucide-react";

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
import { createCalendarEvent } from "@/lib/calendar-events.server";
import { EventAgenda, EVENT_KINDS, styleFor } from "@/components/calendar/EventViews";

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
type EventType = (typeof EVENT_TYPES)[number];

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
  const { data: events, loading, reload } = useCalendarEvents(session?.schoolId ?? null);
  const [view, setView] = useState<"month" | "list">("month");
  const [dialogOpen, setDialogOpen] = useState(false);

  // Form state
  const [title, setTitle] = useState("");
  const [eventType, setEventType] = useState<EventType>("Event");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [startTime, setStartTime] = useState("");
  const [offset, setOffset] = useState(0);
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  const list = events ?? [];
  const shown = new Date(new Date().getFullYear(), new Date().getMonth() + offset, 1);
  const year = shown.getFullYear();
  const month = shown.getMonth();

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstWeekday = new Date(year, month, 1).getDay();

  const eventsByDay = useMemo(() => {
    const map = new Map<number, CalendarEventRow[]>();
    list.forEach((ev) => {
      const start = new Date(ev.starts_at);
      const end = ev.ends_at ? new Date(ev.ends_at) : start;
      const first = new Date(year, month, 1).getTime();
      const last = new Date(year, month + 1, 0, 23, 59).getTime();
      if (end.getTime() < first || start.getTime() > last) return;
      const from = start.getTime() >= first ? start.getDate() : 1;
      const to = end.getTime() <= last ? end.getDate() : daysInMonth;
      for (let d = from; d <= to; d++) {
        map.set(d, [...(map.get(d) ?? []), ev]);
      }
    });
    return map;
  }, [list, month, year, daysInMonth]);

  const sorted = [...list].sort((a, b) => a.starts_at.localeCompare(b.starts_at));

  function resetForm() {
    setTitle("");
    setEventType("Event");
    setStartsAt("");
    setEndsAt("");
    setStartTime("");
    setDescription("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    // Validation
    if (!title.trim()) {
      toast.error("Please enter an event title.");
      return;
    }
    if (!startsAt) {
      toast.error("Please pick the date.");
      return;
    }
    if (endsAt && endsAt < startsAt) {
      toast.error("The last day cannot be before the first day.");
      return;
    }

    setSaving(true);
    try {
      const result = await createCalendarEvent({
        data: {
          title: title.trim(),
          type: eventType,
          startsAt: new Date(`${startsAt}T${startTime || "00:00"}:00`).toISOString(),
          endsAt: endsAt ? new Date(`${endsAt}T23:59:00`).toISOString() : null,
          description: description.trim() || null,
          schoolId: session?.schoolId ?? "",
          userId: session?.userId ?? "",
        },
      });

      if (result.ok) {
        toast.success("Event created successfully.");
        resetForm();
        setDialogOpen(false);
        reload();
      } else {
        toast.error(result.error);
      }
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to create event. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  function handleDialogChange(open: boolean) {
    setDialogOpen(open);
    if (!open && saving) return; // prevent closing while saving
    if (!open) resetForm();
  }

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
            <Dialog open={dialogOpen} onOpenChange={handleDialogChange}>
              <DialogTrigger asChild>
                <Button size="sm"><Plus className="mr-1 size-3.5" /> Add event</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Add to school calendar</DialogTitle></DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-5">
                  <div>
                    <label className="block text-sm font-medium text-foreground" htmlFor="event-title">What is happening?</label>
                    <Input id="event-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Mid-term break, Maths exam, PTA meeting" className="mt-1.5" disabled={saving} />
                  </div>

                  <div>
                    <p className="text-sm font-medium text-foreground">What kind is it?</p>
                    <div className="mt-1.5 grid grid-cols-2 gap-2">
                      {EVENT_KINDS.map((k) => {
                        const on = eventType === k.value;
                        const st = styleFor(k.value);
                        return (
                          <button
                            key={k.value}
                            type="button"
                            disabled={saving}
                            onClick={() => setEventType(k.value as EventType)}
                            className={cn("flex items-center gap-2 rounded-xl border p-2.5 text-left transition", on ? "border-navy bg-navy/5 ring-1 ring-navy" : "border-hairline hover:bg-secondary/50")}
                          >
                            <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", st.chip)}><k.icon className="size-4" /></span>
                            <span className="min-w-0">
                              <span className="block text-sm font-medium leading-tight">{k.label}</span>
                              <span className="block truncate text-[11px] text-muted-foreground">{k.hint}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-sm font-medium text-foreground" htmlFor="event-start">Date</label>
                      <Input id="event-start" type="date" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className="mt-1.5" disabled={saving} />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-foreground" htmlFor="event-time">Time <span className="font-normal text-muted-foreground">(if any)</span></label>
                      <Input id="event-time" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="mt-1.5" disabled={saving} />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-foreground" htmlFor="event-end">Last day <span className="font-normal text-muted-foreground">(only if it lasts more than one day)</span></label>
                    <Input id="event-end" type="date" value={endsAt} min={startsAt || undefined} onChange={(e) => setEndsAt(e.target.value)} className="mt-1.5" disabled={saving} />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-foreground" htmlFor="event-desc">Note for teachers and parents <span className="font-normal text-muted-foreground">(optional)</span></label>
                    <Textarea id="event-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. School resumes on Monday 5 January" className="mt-1.5" rows={3} disabled={saving} />
                  </div>

                  <DialogFooter className="gap-2">
                    <Button type="button" variant="outline" onClick={() => handleDialogChange(false)} disabled={saving}>Cancel</Button>
                    <Button type="submit" disabled={saving}>
                      {saving ? (<><Loader2 className="mr-1.5 size-4 animate-spin" /> Saving…</>) : "Add to calendar"}
                    </Button>
                  </DialogFooter>
                </form>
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
        <SectionCard
          title={monthLabel(year, month)}
          actions={
            <div className="flex items-center gap-1">
              <Button variant="outline" size="sm" onClick={() => setOffset((o) => o - 1)} aria-label="Previous month"><ChevronLeft className="size-4" /></Button>
              <Button variant="outline" size="sm" onClick={() => setOffset(0)}>Today</Button>
              <Button variant="outline" size="sm" onClick={() => setOffset((o) => o + 1)} aria-label="Next month"><ChevronRight className="size-4" /></Button>
            </div>
          }
        >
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
                  <div className={cn("numeric text-xs", day === new Date().getDate() && offset === 0 ? "inline-flex size-5 items-center justify-center rounded-full bg-navy text-navy-foreground" : "text-muted-foreground")}>{day}</div>
                  <div className="mt-1 space-y-1">
                    {dayEvents.slice(0, 2).map((ev) => {
                      const type = ev.type ?? "Event";
                      return (
                        <div
                          key={ev.id}
                          className={cn("block w-full truncate rounded px-1 py-0.5 text-left text-[10px] font-medium", styleFor(type).chip)}
                          title={ev.title}
                        >
                          {ev.title}
                        </div>
                      );
                    })}
                    {dayEvents.length > 2 ? <div className="text-[10px] text-muted-foreground">+{dayEvents.length - 2} more</div> : null}
                  </div>
                </div>
              );
            })}
          </div>
        </SectionCard>
      ) : (
        <EventAgenda events={list} />
      )}
    </div>
  );
}
