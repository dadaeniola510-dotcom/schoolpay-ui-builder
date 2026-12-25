/** School days = Monday to Friday between the term start and end, minus public holidays. */
export function ymd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseYmd(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1);
}

/** Dates (YYYY-MM-DD) covered by holiday events (inclusive range per event). */
export function holidayDates(events: { starts_at: string; ends_at?: string | null; type?: string | null }[]): Set<string> {
  const out = new Set<string>();
  for (const e of events) {
    if ((e.type ?? "").toLowerCase() !== "holiday") continue;
    const s = new Date(e.starts_at);
    const en = e.ends_at ? new Date(e.ends_at) : s;
    const cur = new Date(s.getFullYear(), s.getMonth(), s.getDate());
    const end = new Date(en.getFullYear(), en.getMonth(), en.getDate());
    for (let i = 0; i < 400 && cur <= end; i++) {
      out.add(ymd(cur));
      cur.setDate(cur.getDate() + 1);
    }
  }
  return out;
}

/** Every school day from `start` to `end` (inclusive), skipping weekends and holidays. */
export function schoolDays(start: string, end: string, holidays: Set<string> = new Set()): string[] {
  const days: string[] = [];
  const cur = parseYmd(start);
  const last = parseYmd(end);
  for (let i = 0; i < 400 && cur <= last; i++) {
    const dow = cur.getDay();
    const key = ymd(cur);
    if (dow !== 0 && dow !== 6 && !holidays.has(key)) days.push(key);
    cur.setDate(cur.getDate() + 1);
  }
  return days;
}
