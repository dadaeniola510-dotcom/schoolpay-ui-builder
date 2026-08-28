import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { CalendarDays, List, LayoutGrid, Plus, Pencil, Trash2, RotateCcw } from "lucide-react";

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
import { CALENDAR_EVENTS, type CalendarEvent } from "@/lib/mock/principal";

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

const EVENT_TYPES: CalendarEvent["type"][] = ["Holiday", "Exam", "Meeting", "Event", "Deadline"];

const typeTone: Record<CalendarEvent["type"], "gold" | "emerald" | "slate" | "navy" | "danger"> = {
  Holiday: "emerald",
  Exam: "danger",
  Meeting: "navy",
  Event: "gold",
  Deadline: "slate",
};

type FormState = {
  title: string;
  type: CalendarEvent["type"];
  start: string;
  end: string;
  description: string;
};

const emptyForm: FormState = { title: "", type: "Event", start: "", end: "", description: "" };

function monthLabel(y: number, m: number) {
  return new Date(y, m, 1).toLocaleDateString("en-NG", { month: "long", year: "numeric" });
}

function CalendarPage() {
  const [events, setEvents] = useState<CalendarEvent[] | null>(CALENDAR_EVENTS);
  const [view, setView] = useState<"month" | "list">("month");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);

  const list = events ?? [];
  const cursor = new Date(2025, 10, 1);
  const year = cursor.getFullYear();
  const month = cursor.getMonth();

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstWeekday = new Date(year, month, 1).getDay();

  const eventsByDay = useMemo(() => {
    const map = new Map<number, CalendarEvent[]>();
    list.forEach((ev) => {
      const start = new Date(ev.start);
      const end = new Date(ev.end);
      if (start.getFullYear() !== year || start.getMonth() !== month) {
        if (end.getFullYear() !== year || end.getMonth() !== month) return;
      }
      const from = start.getMonth() === month ? start.getDate() : 1;
      const to = end.getMonth() === month ? end.getDate() : daysInMonth;
      for (let d = from; d <= to; d++) {
        map.set(d, [...(map.get(d) ?? []), ev]);
      }
    });
    return map;
  }, [list, year, month, daysInMonth]);

  function openCreate() {
    setEditingId(null);
    setForm(emptyForm);
    setDialogOpen(true);
  }

  function openEdit(ev: CalendarEvent) {
    setEditingId(ev.id);
    setForm({ title: ev.title, type: ev.type, start: ev.start, end: ev.end, description: ev.description });
    setDialogOpen(true);
  }

  function save() {
    if (!form.title.trim() || !form.start || !form.end) {
      toast.error("Title, start date, and end date are required");
      return;
    }
    if (editingId) {
      setEvents((prev) =>
        (prev ?? []).map((ev) => (ev.id === editingId ? { ...ev, ...form } : ev)),
      );
      toast.success("Event updated");
    } else {
      const newEvent: CalendarEvent = { id: `ce${Date.now()}`, ...form };
      setEvents((prev) => [...(prev ?? []), newEvent]);
      toast.success("Event created");
    }
    setDialogOpen(false);
  }

  function remove(id: string) {
    setEvents((prev) => (prev ?? []).filter((ev) => ev.id !== id));
    toast("Event deleted");
  }

  const sorted = [...list].sort((a, b) => a.start.localeCompare(b.start));

  return (
    <div>
      <PageHeader
        title="School Calendar"
        description={`Term events for ${monthLabel(year, month)} and beyond.`}
        actions={
          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-lg border border-hairline p-0.5">
              <button
                onClick={() => setView("month")}
                className={cn("flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium", view === "month" ? "bg-navy text-navy-foreground" : "text-muted-foreground")}
              >
                <LayoutGrid className="size-3.5" /> Month
              </button>
              <button
                onClick={() => setView("list")}
                className={cn("flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium", view === "list" ? "bg-navy text-navy-foreground" : "text-muted-foreground")}
              >
                <List className="size-3.5" /> List
              </button>
            </div>
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button size="sm" onClick={openCreate}>
                  <Plus className="mr-1 size-3.5" /> New event
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{editingId ? "Edit event" : "Create event"}</DialogTitle>
                </DialogHeader>
                <div className="space-y-3">
                  <div>
                    <label className="text-xs font-medium text-muted-foreground">Title</label>
                    <Input className="mt-1" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground">Event type</label>
                    <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v as CalendarEvent["type"] })}>
                      <SelectTrigger className="mt-1 w-full"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {EVENT_TYPES.map((t) => (
                          <SelectItem key={t} value={t}>{t}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-medium text-muted-foreground">Start date</label>
                      <Input type="date" className="mt-1" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-muted-foreground">End date</label>
                      <Input type="date" className="mt-1" value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground">Description</label>
                    <Textarea className="mt-1" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                  </div>
                </div>
                <DialogFooter>
                  <Button onClick={save}>{editingId ? "Save changes" : "Create event"}</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        }
      />

      {events === null || list.length === 0 ? (
        <SectionCard
          title="Calendar"
          actions={
            events === null ? (
              <Button size="sm" variant="outline" onClick={() => { setEvents(CALENDAR_EVENTS); toast.success("Sample data restored"); }}>
                <RotateCcw className="mr-1 size-3.5" /> Restore data
              </Button>
            ) : undefined
          }
        >
          <EmptyState
            icon={CalendarDays}
            title="No events scheduled"
            description="Create a new event, or restore the sample term calendar."
            actionLabel={events === null ? "Restore data" : "New event"}
            onAction={() => (events === null ? (setEvents(CALENDAR_EVENTS), toast.success("Sample data restored")) : openCreate())}
          />
        </SectionCard>
      ) : view === "month" ? (
        <SectionCard
          title={monthLabel(year, month)}
          actions={
            <Button size="sm" variant="outline" onClick={() => { setEvents(null); toast("Calendar cleared"); }}>
              <Trash2 className="mr-1 size-3.5" /> Clear data
            </Button>
          }
        >
          <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div key={d} className="py-1">{d}</div>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1.5">
            {Array.from({ length: firstWeekday }).map((_, i) => (
              <div key={`empty-${i}`} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const day = i + 1;
              const dayEvents = eventsByDay.get(day) ?? [];
              return (
                <div key={day} className="min-h-[86px] rounded-lg border border-hairline p-1.5">
                  <div className="numeric text-xs text-muted-foreground">{day}</div>
                  <div className="mt-1 space-y-1">
                    {dayEvents.slice(0, 2).map((ev) => (
                      <button
                        key={ev.id}
                        onClick={() => openEdit(ev)}
                        className="block w-full truncate rounded bg-gold-soft px-1 py-0.5 text-left text-[10px] font-medium text-gold-foreground"
                        title={ev.title}
                      >
                        {ev.title}
                      </button>
                    ))}
                    {dayEvents.length > 2 ? (
                      <div className="text-[10px] text-muted-foreground">+{dayEvents.length - 2} more</div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </SectionCard>
      ) : (
        <SectionCard
          title="All events"
          actions={
            <Button size="sm" variant="outline" onClick={() => { setEvents(null); toast("Calendar cleared"); }}>
              <Trash2 className="mr-1 size-3.5" /> Clear data
            </Button>
          }
        >
          <div className="space-y-2.5">
            {sorted.map((ev) => (
              <div key={ev.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-hairline px-3.5 py-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">{ev.title}</span>
                    <Pill tone={typeTone[ev.type]}>{ev.type}</Pill>
                  </div>
                  <div className="numeric mt-1 text-xs text-muted-foreground">
                    {ev.start === ev.end ? ev.start : `${ev.start} → ${ev.end}`}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{ev.description}</p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => openEdit(ev)}>
                    <Pencil className="size-3.5" />
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => remove(ev.id)}>
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      )}
    </div>
  );
}
