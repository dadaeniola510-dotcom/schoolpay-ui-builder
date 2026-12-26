import { CalendarDays, Flag, GraduationCap, PartyPopper, Sun, Users } from "lucide-react";

import { cn } from "@/lib/utils";

export type CalEvent = {
  id: string;
  title: string;
  type: string | null;
  description: string | null;
  starts_at: string;
  ends_at: string | null;
};

export const EVENT_KINDS = [
  { value: "Holiday", label: "Holiday", hint: "No school", icon: Sun },
  { value: "Exam", label: "Exam / Test", hint: "Tests and exams", icon: GraduationCap },
  { value: "Meeting", label: "Meeting", hint: "PTA or staff meeting", icon: Users },
  { value: "Event", label: "School event", hint: "Sports, party, trip", icon: PartyPopper },
  { value: "Deadline", label: "Deadline", hint: "Last day for something", icon: Flag },
] as const;

export const KIND_STYLE: Record<string, { chip: string; bar: string; badge: string; label: string }> = {
  Holiday: { chip: "bg-emerald-50 text-emerald-700", bar: "bg-emerald-500", badge: "bg-emerald-50 text-emerald-700", label: "Holiday" },
  Exam: { chip: "bg-red-50 text-red-700", bar: "bg-red-500", badge: "bg-red-50 text-red-700", label: "Exam / Test" },
  Meeting: { chip: "bg-sky-50 text-sky-700", bar: "bg-sky-500", badge: "bg-sky-50 text-sky-700", label: "Meeting" },
  Event: { chip: "bg-amber-50 text-amber-700", bar: "bg-amber-500", badge: "bg-amber-50 text-amber-700", label: "School event" },
  Deadline: { chip: "bg-violet-50 text-violet-700", bar: "bg-violet-500", badge: "bg-violet-50 text-violet-700", label: "Deadline" },
};
export const styleFor = (t: string | null) => KIND_STYLE[t ?? "Event"] ?? KIND_STYLE["Event"]!;

const MS_DAY = 86_400_000;
function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export function whenLabel(ev: CalEvent, now = new Date()): string {
  const s = startOfDay(new Date(ev.starts_at));
  const e = ev.ends_at ? startOfDay(new Date(ev.ends_at)) : s;
  const today = startOfDay(now);
  if (today >= s && today <= e) return s === e ? "Today" : "Happening now";
  if (e < today) return "Done";
  const diff = Math.round((s - today) / MS_DAY);
  return diff === 1 ? "Tomorrow" : `In ${diff} days`;
}

function hasTime(iso: string) {
  const d = new Date(iso);
  return d.getHours() !== 0 || d.getMinutes() !== 0;
}

export function rangeText(ev: CalEvent): string {
  const s = new Date(ev.starts_at);
  const day = (d: Date) => d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  let out = day(s);
  if (ev.ends_at) {
    const e = new Date(ev.ends_at);
    if (startOfDay(e) !== startOfDay(s)) out += ` – ${day(e)}`;
  }
  if (hasTime(ev.starts_at)) out += ` · ${s.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true })}`;
  return out;
}

function DateBadge({ ev }: { ev: CalEvent }) {
  const s = new Date(ev.starts_at);
  const st = styleFor(ev.type);
  return (
    <div className={cn("flex w-14 shrink-0 flex-col items-center rounded-xl py-2", st.badge)}>
      <span className="text-[10px] font-semibold uppercase tracking-wide">{s.toLocaleDateString("en-GB", { month: "short" })}</span>
      <span className="font-display text-xl leading-none">{s.getDate()}</span>
    </div>
  );
}

export function EventRow({ ev }: { ev: CalEvent }) {
  const st = styleFor(ev.type);
  const when = whenLabel(ev);
  const past = when === "Done";
  return (
    <li className={cn("flex items-start gap-3 py-3.5", past && "opacity-55")}>
      <DateBadge ev={ev} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-medium text-ink-navy">{ev.title}</p>
          <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", st.chip)}>{st.label}</span>
        </div>
        <p className="mt-0.5 text-xs text-slate-500">{rangeText(ev)}</p>
        {ev.description && <p className="mt-1 text-xs leading-relaxed text-slate-600">{ev.description}</p>}
      </div>
      <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium", past ? "bg-slate-100 text-slate-500" : when === "Today" || when === "Happening now" ? "bg-ink-navy text-white" : "bg-parchment text-ink-navy")}>
        {when}
      </span>
    </li>
  );
}

/** Next-up card + upcoming list grouped by month. Past events sit under "Earlier". */
export function EventAgenda({ events }: { events: CalEvent[] }) {
  const sorted = [...events].sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const today = startOfDay(new Date());
  const isPast = (e: CalEvent) => startOfDay(new Date(e.ends_at ?? e.starts_at)) < today;
  const upcoming = sorted.filter((e) => !isPast(e));
  const earlier = sorted.filter(isPast).reverse();
  const next = upcoming[0];

  const groups = new Map<string, CalEvent[]>();
  for (const e of upcoming) {
    const k = new Date(e.starts_at).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }

  return (
    <div className="space-y-6">
      {next ? (
        <div className="relative overflow-hidden rounded-2xl bg-ink-navy p-5 text-parchment">
          <div className={cn("absolute inset-y-0 left-0 w-1.5", styleFor(next.type).bar)} />
          <p className="text-[11px] font-semibold uppercase tracking-widest text-brass-gold-soft">Coming up next</p>
          <p className="mt-1.5 font-display text-2xl leading-snug">{next.title}</p>
          <p className="mt-1 text-sm text-parchment/75">{rangeText(next)}</p>
          <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs">
            <CalendarDays className="size-3.5" /> {whenLabel(next)}
          </span>
        </div>
      ) : null}

      {[...groups.entries()].map(([month, evs]) => (
        <section key={month} className="rounded-2xl border border-hairline bg-white p-5 shadow-sm">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-lg text-ink-navy">{month}</h2>
            <span className="text-xs text-slate-500">{evs.length} {evs.length === 1 ? "event" : "events"}</span>
          </div>
          <ul className="mt-2 divide-y divide-hairline">{evs.map((e) => <EventRow key={e.id} ev={e} />)}</ul>
        </section>
      ))}

      {earlier.length > 0 && (
        <section className="rounded-2xl border border-hairline bg-white/60 p-5">
          <h2 className="font-display text-lg text-slate-500">Earlier</h2>
          <ul className="mt-2 divide-y divide-hairline">{earlier.map((e) => <EventRow key={e.id} ev={e} />)}</ul>
        </section>
      )}

      <div className="flex flex-wrap gap-2 text-[11px]">
        {Object.entries(KIND_STYLE).map(([k, v]) => (
          <span key={k} className={cn("rounded-full px-2.5 py-1 font-medium", v.chip)}>{v.label}</span>
        ))}
      </div>
    </div>
  );
}
