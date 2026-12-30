import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, CalendarPlus, CheckCircle2, Loader2, Send, Trash2 } from "lucide-react";

import { Pill } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { niceDate, niceTime } from "@/lib/timetable-shared";
import {
  deleteExamTimetableServer,
  generateExamTimetableServer,
  getExamTimetableServer,
  listExamTimetablesServer,
  publishExamTimetableServer,
  updateExamEntryServer,
  type ExamEntry,
  type ExamTimetableHeader,
  type TimetableSetup,
} from "@/lib/timetable.server";

export function ExamTimetableManager({ setup }: { setup: TimetableSetup }) {
  const [items, setItems] = useState<ExamTimetableHeader[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    const r = await listExamTimetablesServer({ data: {} }).catch(() => null);
    setItems(r && r.ok ? r.items : []);
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (openId) return <Detail id={openId} onBack={() => { setOpenId(null); void load(); }} />;
  if (creating) return <CreateForm setup={setup} onCancel={() => setCreating(false)} onCreated={(id) => { setCreating(false); setOpenId(id); }} />;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-md text-sm text-muted-foreground">Pick the dates and classes. We lay out every paper with no clashes. You can move any paper, then publish to tell parents, pupils and teachers.</p>
        <Button onClick={() => setCreating(true)}><CalendarPlus className="mr-1.5 size-4" /> New exam timetable</Button>
      </div>
      {items === null ? (
        <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading…</p>
      ) : items.length === 0 ? (
        <p className="mt-6 rounded-xl border border-dashed border-hairline p-8 text-center text-sm text-muted-foreground">No exam timetable yet.</p>
      ) : (
        <ul className="mt-5 divide-y divide-border/70 rounded-xl border border-hairline">
          {items.map((t) => (
            <li key={t.id}>
              <button onClick={() => setOpenId(t.id)} className="flex w-full items-center justify-between gap-3 p-4 text-left hover:bg-secondary/40">
                <span>
                  <span className="block font-medium">{t.title}</span>
                  <span className="text-xs text-muted-foreground">{niceDate(t.startsOn)} to {niceDate(t.endsOn)} · {t.entries} papers</span>
                </span>
                <Pill tone={t.status === "published" ? "emerald" : "gold"}>{t.status === "published" ? "Published" : "Draft"}</Pill>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function CreateForm({ setup, onCancel, onCreated }: { setup: TimetableSetup; onCancel: () => void; onCreated: (id: string) => void }) {
  const term = new Date().getFullYear();
  const [title, setTitle] = useState("End of term exams");
  const [startsOn, setStartsOn] = useState("");
  const [endsOn, setEndsOn] = useState("");
  const [two, setTwo] = useState(false);
  const [m, setM] = useState({ startsAt: "08:30", endsAt: "10:30" });
  const [a, setA] = useState({ startsAt: "11:30", endsAt: "13:30" });
  const [classIds, setClassIds] = useState<string[]>(setup.classes.filter((c) => setup.classSubjects.some((s) => s.classId === c.id)).map((c) => c.id));
  const [skips, setSkips] = useState<string[]>([]);
  const [skipInput, setSkipInput] = useState("");
  const [busy, setBusy] = useState(false);
  void term;

  async function go() {
    setBusy(true);
    const r = await generateExamTimetableServer({
      data: { title, startsOn, endsOn, papersPerDay: two ? 2 : 1, morning: m, afternoon: a, classIds, skipDates: skips },
    }).catch(() => null);
    setBusy(false);
    if (!r || !r.ok) return toast.error(r && !r.ok ? r.error : "Could not build it.");
    toast.success(`${r.papers} papers laid out`);
    onCreated(r.id);
  }

  const inp = "mt-1 h-10 w-full rounded-lg border border-hairline bg-background px-3 text-sm";
  return (
    <div className="space-y-4">
      <button onClick={onCancel} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Back</button>
      <div>
        <label className="text-xs text-muted-foreground">Name</label>
        <input value={title} onChange={(e) => setTitle(e.target.value)} className={inp} maxLength={80} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="text-xs text-muted-foreground">First exam day</label><input type="date" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} className={inp} /></div>
        <div><label className="text-xs text-muted-foreground">Last exam day</label><input type="date" value={endsOn} min={startsOn} onChange={(e) => setEndsOn(e.target.value)} className={inp} /></div>
      </div>
      <p className="text-xs text-muted-foreground">Saturdays and Sundays are skipped automatically.</p>

      <div className="rounded-xl border border-hairline p-3">
        <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={two} onChange={(e) => setTwo(e.target.checked)} /> Allow two papers a day</label>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <p className="text-xs text-muted-foreground">{two ? "First paper" : "Paper time"}</p>
            <div className="mt-1 flex gap-2"><input type="time" value={m.startsAt} onChange={(e) => setM({ ...m, startsAt: e.target.value })} className={inp} /><input type="time" value={m.endsAt} onChange={(e) => setM({ ...m, endsAt: e.target.value })} className={inp} /></div>
          </div>
          {two ? (
            <div>
              <p className="text-xs text-muted-foreground">Second paper</p>
              <div className="mt-1 flex gap-2"><input type="time" value={a.startsAt} onChange={(e) => setA({ ...a, startsAt: e.target.value })} className={inp} /><input type="time" value={a.endsAt} onChange={(e) => setA({ ...a, endsAt: e.target.value })} className={inp} /></div>
            </div>
          ) : null}
        </div>
      </div>

      <div>
        <p className="text-xs text-muted-foreground">Days off (public holidays, etc.)</p>
        <div className="mt-1 flex gap-2">
          <input type="date" value={skipInput} onChange={(e) => setSkipInput(e.target.value)} className={inp} />
          <Button variant="outline" onClick={() => { if (skipInput && !skips.includes(skipInput)) setSkips([...skips, skipInput]); setSkipInput(""); }}>Add</Button>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {skips.map((d) => (
            <button key={d} onClick={() => setSkips(skips.filter((x) => x !== d))} className="rounded-full border border-hairline px-2.5 py-1 text-xs">{niceDate(d)} ✕</button>
          ))}
        </div>
      </div>

      <div>
        <p className="text-xs text-muted-foreground">Classes taking exams</p>
        <div className="mt-1 grid gap-1.5 sm:grid-cols-3">
          {setup.classes.map((c) => {
            const has = setup.classSubjects.some((s) => s.classId === c.id);
            return (
              <label key={c.id} className={`flex items-center gap-2 text-sm ${has ? "" : "opacity-50"}`}>
                <input type="checkbox" disabled={!has} checked={classIds.includes(c.id)} onChange={(e) => setClassIds((x) => (e.target.checked ? [...x, c.id] : x.filter((y) => y !== c.id)))} />
                {c.name}{has ? "" : " (no subjects yet)"}
              </label>
            );
          })}
        </div>
      </div>

      <Button onClick={go} disabled={busy || !startsOn || !endsOn || classIds.length === 0}>
        {busy ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null} Build exam timetable
      </Button>
    </div>
  );
}

function Detail({ id, onBack }: { id: string; onBack: () => void }) {
  const [data, setData] = useState<{ header: ExamTimetableHeader; entries: ExamEntry[] } | null>(null);
  const [classFilter, setClassFilter] = useState("all");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await getExamTimetableServer({ data: { id } }).catch(() => null);
    if (r && r.ok) setData({ header: r.header, entries: r.entries });
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  const classes = useMemo(() => [...new Map((data?.entries ?? []).map((e) => [e.classId, e.className])).entries()], [data]);
  const byDate = useMemo(() => {
    const m = new Map<string, ExamEntry[]>();
    for (const e of data?.entries ?? []) {
      if (classFilter !== "all" && e.classId !== classFilter) continue;
      m.set(e.date, [...(m.get(e.date) ?? []), e]);
    }
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [data, classFilter]);

  async function move(e: ExamEntry, date: string, session: "morning" | "afternoon") {
    const r = await updateExamEntryServer({ data: { entryId: e.id, date, session } }).catch(() => null);
    if (!r || !r.ok) return toast.error(r && !r.ok ? r.error : "Could not move it.");
    void load();
  }
  async function publish() {
    if (!confirm("Publish this timetable? Parents, pupils and teachers will be notified.")) return;
    setBusy(true);
    const r = await publishExamTimetableServer({ data: { id } }).catch(() => null);
    setBusy(false);
    if (!r || !r.ok) return toast.error(r && !r.ok ? r.error : "Could not publish.");
    toast.success(`Published. ${r.notified} people notified.`);
    void load();
  }
  async function remove() {
    if (!confirm("Delete this exam timetable?")) return;
    const r = await deleteExamTimetableServer({ data: { id } }).catch(() => null);
    if (!r || !r.ok) return toast.error(r && !r.ok ? r.error : "Could not delete.");
    onBack();
  }

  if (!data) return <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading…</p>;
  const published = data.header.status === "published";

  return (
    <div>
      <button onClick={onBack} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> All exam timetables</button>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-xl font-semibold">{data.header.title}</h3>
          <p className="text-xs text-muted-foreground">{data.entries.length} papers · {published ? "Published" : "Draft: not visible to parents yet"}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={remove}><Trash2 className="mr-1 size-4" /> Delete</Button>
          {!published ? (
            <Button onClick={publish} disabled={busy}>{busy ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : <Send className="mr-1.5 size-4" />} Publish</Button>
          ) : (
            <Pill tone="emerald"><CheckCircle2 className="size-3" /> Live</Pill>
          )}
        </div>
      </div>

      <select value={classFilter} onChange={(e) => setClassFilter(e.target.value)} className="mt-4 h-10 rounded-lg border border-hairline bg-background px-3 text-sm">
        <option value="all">All classes</option>
        {classes.map(([cid, name]) => <option key={cid} value={cid}>{name}</option>)}
      </select>

      <div className="mt-4 space-y-4">
        {byDate.map(([date, list]) => (
          <section key={date}>
            <h4 className="text-sm font-semibold">{niceDate(date)}</h4>
            <ul className="mt-1.5 divide-y divide-border/70 rounded-xl border border-hairline">
              {list.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3 text-sm">
                  <span className="w-16 font-medium">{e.className}</span>
                  <span className="min-w-0 flex-1">{e.subjectName}</span>
                  <span className="text-xs text-muted-foreground">{niceTime(e.startsAt)} – {niceTime(e.endsAt)}</span>
                  <input type="date" defaultValue={e.date} onChange={(ev) => ev.target.value && move(e, ev.target.value, e.session)} aria-label="Move to date" className="h-8 rounded-lg border border-hairline bg-background px-2 text-xs" />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
