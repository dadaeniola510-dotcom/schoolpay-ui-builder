/** Timetable constants and helpers shared by the browser and the server. */
export const DAYS = [
  { n: 1, short: "Mon", long: "Monday" },
  { n: 2, short: "Tue", long: "Tuesday" },
  { n: 3, short: "Wed", long: "Wednesday" },
  { n: 4, short: "Thu", long: "Thursday" },
  { n: 5, short: "Fri", long: "Friday" },
] as const;

export type PeriodKind = "lesson" | "short_break" | "long_break" | "assembly" | "closing";

export type BellRow = { label: string; kind: PeriodKind; startsAt: string; endsAt: string };

export const KIND_LABEL: Record<PeriodKind, string> = {
  lesson: "Lesson",
  short_break: "Short break",
  long_break: "Long break",
  assembly: "Assembly",
  closing: "Closing",
};

/** A typical Nigerian school day. `close` picks when school ends. */
export function presetBell(close: "14:00" | "15:00"): BellRow[] {
  const rows: BellRow[] = [
    { label: "Assembly", kind: "assembly", startsAt: "07:45", endsAt: "08:00" },
    { label: "Period 1", kind: "lesson", startsAt: "08:00", endsAt: "08:40" },
    { label: "Period 2", kind: "lesson", startsAt: "08:40", endsAt: "09:20" },
    { label: "Short break", kind: "short_break", startsAt: "09:20", endsAt: "09:40" },
    { label: "Period 3", kind: "lesson", startsAt: "09:40", endsAt: "10:20" },
    { label: "Period 4", kind: "lesson", startsAt: "10:20", endsAt: "11:00" },
    { label: "Period 5", kind: "lesson", startsAt: "11:00", endsAt: "11:40" },
    { label: "Long break", kind: "long_break", startsAt: "11:40", endsAt: "12:20" },
    { label: "Period 6", kind: "lesson", startsAt: "12:20", endsAt: "13:00" },
    { label: "Period 7", kind: "lesson", startsAt: "13:00", endsAt: "13:40" },
  ];
  if (close === "15:00") {
    rows.push(
      { label: "Short break", kind: "short_break", startsAt: "13:40", endsAt: "13:55" },
      { label: "Period 8", kind: "lesson", startsAt: "13:55", endsAt: "14:35" },
      { label: "Closing", kind: "closing", startsAt: "14:35", endsAt: "15:00" },
    );
  } else {
    rows.push({ label: "Closing", kind: "closing", startsAt: "13:40", endsAt: "14:00" });
  }
  return rows;
}

/** 13:40 -> 1:40pm */
export function niceTime(t: string): string {
  const [h, m] = t.split(":").map(Number);
  const hh = (h ?? 0) % 12 || 12;
  return `${hh}:${String(m ?? 0).padStart(2, "0")}${(h ?? 0) >= 12 ? "pm" : "am"}`;
}

export function niceDate(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "long" });
}
