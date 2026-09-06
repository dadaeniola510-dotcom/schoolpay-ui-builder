import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { CalendarDays, List, LayoutGrid, Plus, Loader2 } from "lucide-react";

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
type EventType = (typeof EVENT_TYPES)[number];

const typeTone: Record<string, "gold" | "emerald" | "slate" | "navy" | "danger"> = {
  Holiday: "emerald",
  Exam: "danger",
  Meeting: "navy",
  Event: "gold",
  Deadline: "slate",
};

/** Parses the type from the description field (stored as "type — description"). */
function parseEventType(desc: string | null): { type: string; description: string | null } {
  if (!desc) return { type: "Event", description: null };
  const idx = desc.indexOf(" — ");
  if (idx === -1) return { type: desc, description: null };
  return { type: desc.slice(0, idx), description: desc.slice(idx + 3) };
}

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
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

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

  function resetForm() {
    setTitle("");
    setEventType("Event");
    setStartsAt("");
    setEndsAt("");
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
      toast.error("Please select a start date and time.");
      return;
    }
    if (endsAt && new Date(endsAt) < new Date(startsAt)) {
      toast.error("End date cannot be before the start date.");
      return;
    }

    setSaving(true);
    try {
      const result = await createCalendarEvent({
        data: {
          title: title.trim(),
          type: eventType,
          startsAt: new Date(startsAt).toISOString(),
          endsAt: endsAt ? new Date(endsAt).toISOString() : null,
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
                <Button size="sm"><Plus className="mr-1 size-3.5" /> New event</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Create event</DialogTitle></DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-4">
                  {/* Title */}
                  <div>
                    <label className="block text-sm font-medium text-foreground" htmlFor="event-title">
                      Event title
                    </label>
                    <Input
                      id="event-title"
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Mid-term break"
                      className="mt-1.5"
                      disabled={saving}
                    />
                  </div>

                  {/* Type */}
                  <div>
                    <label className="block text-sm font-medium text-foreground" htmlFor="event-type">
                      Type
                    </label>
                    <Select
                      value={eventType}
                      onValueChange={(v) => setEventType(v as EventType)}
                      disabled={saving}
                    >
                      <SelectTrigger id="event-type" className="mt-1.5">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {EVENT_TYPES.map((t) => (
                          <SelectItem key={t} value={t}>{t}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Start date/time */}
                  <div>
                    <label className="block text-sm font-medium text-foreground" htmlFor="event-start">
                      Start date & time
                    </label>
                    <Input
                      id="event-start"
                      type="datetime-local"
                      value={startsAt}
                      onChange={(e) => setStartsAt(e.target.value)}
                      className="mt-1.5"
                      disabled={saving}
                    />
                  </div>

                  {/* End date/time */}
                  <div>
                    <label className="block text-sm font-medium text-foreground" htmlFor="event-end">
                      End date & time <span className="text-muted-foreground">(optional)</span>
                    </label>
                    <Input
                      id="event-end"
                      type="datetime-local"
                      value={endsAt}
                      onChange={(e) => setEndsAt(e.target.value)}
                      className="mt-1.5"
                      disabled={saving}
                    />
                  </div>

                  {/* Description */}
                  <div>
                    <label className="block text-sm font-medium text-foreground" htmlFor="event-desc">
                      Description <span className="text-muted-foreground">(optional)</span>
                    </label>
                    <Textarea
                      id="event-desc"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Additional details about this event"
                      className="mt-1.5"
                      rows={3}
                      disabled={saving}
                    />
                  </div>

                  <DialogFooter>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => handleDialogChange(false)}
                      disabled={saving}
                    >
                      Cancel
                    </Button>
                    <Button type="submit" disabled={saving}>
                      {saving ? (
                        <>
                          <Loader2 className="mr-1.5 size-4 animate-spin" /> Creating…
                        </>
                      ) : (
                        "Create event"
                      )}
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
                    {dayEvents.slice(0, 2).map((ev) => {
                      const { type } = parseEventType(ev.description);
                      const tone = typeTone[type] ?? "gold";
                      return (
                        <div
                          key={ev.id}
                          className={cn(
                            "block w-full truncate rounded px-1 py-0.5 text-left text-[10px] font-medium",
                            tone === "emerald" && "bg-emerald-soft text-emerald",
                            tone === "danger" && "bg-destructive/10 text-destructive",
                            tone === "navy" && "bg-navy/10 text-navy",
                            tone === "slate" && "bg-secondary text-muted-foreground",
                            tone === "gold" && "bg-gold-soft text-gold-foreground",
                          )}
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
        <SectionCard title="All events">
          <div className="space-y-2.5">
            {sorted.map((ev) => {
              const { type, description: evDesc } = parseEventType(ev.description);
              return (
                <div key={ev.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-hairline px-3.5 py-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">{ev.title}</span>
                      <Pill tone={typeTone[type] ?? "gold"}>{type}</Pill>
                    </div>
                    {evDesc && <p className="mt-0.5 text-xs text-muted-foreground">{evDesc}</p>}
                    <div className="numeric mt-1 text-xs text-muted-foreground">
                      {formatDate(ev.starts_at.slice(0, 10))}
                      {ev.ends_at ? ` → ${formatDate(ev.ends_at.slice(0, 10))}` : ""}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </SectionCard>
      )}
    </div>
  );
}
