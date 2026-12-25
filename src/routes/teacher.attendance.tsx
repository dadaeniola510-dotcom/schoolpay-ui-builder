import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { toast } from "sonner";
import {
  getAttendanceServer,
  getRegisterServer,
  saveAttendanceServer,
  saveRegisterServer,
  setHolidayServer,
  type RegisterWeek,
} from "@/lib/teacher-records.server";

import { EmptyState, LockedCard, Mono, Notice, PageHeader, Panel } from "@/components/teacher/Shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth-context";
import { useSchoolPupils, useTeacherFlags } from "@/lib/supabase-data";

export const Route = createFileRoute("/teacher/attendance")({
  head: () => ({
    meta: [
      { title: "Attendance — SchoolPay Lite" },
      {
        name: "description",
        content: "Mark daily attendance for your class: present, absent, late or excused.",
      },
      { property: "og:title", content: "Attendance — SchoolPay Lite" },
      {
        property: "og:description",
        content: "Mark daily attendance for your class: present, absent, late or excused.",
      },
    ],
  }),
  component: AttendancePage,
});

const statuses = [
  { key: "present", label: "Present" },
  { key: "absent", label: "Absent" },
  { key: "late", label: "Late" },
  { key: "excused", label: "Excused" },
] as const;

type StatusKey = (typeof statuses)[number]["key"];

const chipStyles: Record<StatusKey, string> = {
  present: "bg-emerald-deep text-pure-white border-emerald-deep",
  absent: "bg-destructive text-pure-white border-destructive",
  late: "bg-brass text-ink-navy border-brass",
  excused: "bg-ink-navy text-parchment border-ink-navy",
};

function AttendancePage() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: pupils, loading } = useSchoolPupils(schoolId);
  const flags = useTeacherFlags(schoolId, session?.userId ?? null);

  // Only show pupils in the teacher's assigned class
  const roster = (pupils ?? []).filter(
    (p) => p.active !== false && flags.assignedClassId && p.class_id === flags.assignedClassId,
  );
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [marks, setMarks] = useState<Record<string, StatusKey>>({});
  const [saving, setSaving] = useState(false);
  const [view, setView] = useState<"daily" | "register">("daily");

  // Load whatever was already saved for this date so the register persists.
  useEffect(() => {
    let live = true;
    getAttendanceServer({ data: { date } })
      .then((r) => {
        if (live && r.ok) setMarks(r.marks as Record<string, StatusKey>);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [date, flags.assignedClassId]);

  async function saveRegister() {
    setSaving(true);
    try {
      const r = await saveAttendanceServer({ data: { date, marks } });
      if (r.ok) toast.success("Register saved", { description: `${r.saved} of ${roster.length} pupils marked. Parents can now see it.` });
      else toast.error(r.error);
    } catch (e: any) {
      toast.error(e?.message ?? "Could not save the register.");
    } finally {
      setSaving(false);
    }
  }

  if (!flags.isClassTeacher) {
    return (
      <>
        <PageHeader title="Attendance" />
        <LockedCard
          title="Attendance is for class teachers"
          body="Only the class teacher of a class marks its daily register."
        />
      </>
    );
  }

  function mark(pupilId: string, status: StatusKey, _name: string) {
    setMarks((prev) => ({ ...prev, [pupilId]: status }));
  }

  const counts = statuses.map((s) => ({
    ...s,
    count: Object.values(marks).filter((m) => m === s.key).length,
  }));
  const unmarked = roster.length - Object.keys(marks).length;

  return (
    <>
      <PageHeader
        title="Attendance"
        description="Daily register. Marks apply to the selected date."
        action={
          <Input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="h-10 w-[180px] bg-pure-white"
          />
        }
      />

      <div className="mb-4 inline-flex rounded-xl border border-hairline bg-pure-white p-1 text-sm">
        {([["daily", "Daily"], ["register", "Term register"]] as const).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setView(k)}
            className={`rounded-lg px-4 py-1.5 font-medium ${view === k ? "bg-ink-navy text-white" : "text-slate-muted"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {view === "register" ? <TermRegister /> : null}

      {view === "daily" ? (
      <>
      <Notice tone="gold">
        Saved registers show up in each parent's app under School life → Attendance.
      </Notice>

      <div className="my-6 grid gap-3 sm:grid-cols-5">
        {counts.map((c) => (
          <div
            key={c.key}
            className="rounded-xl border border-hairline bg-pure-white px-4 py-3 shadow-card"
          >
            <p className="text-xs text-slate-muted">{c.label}</p>
            <Mono className="text-xl text-ink-navy">{c.count}</Mono>
          </div>
        ))}
        <div className="rounded-xl border border-dashed border-hairline bg-parchment/70 px-4 py-3">
          <p className="text-xs text-slate-muted">Unmarked</p>
          <Mono className="text-xl text-ink-navy">{unmarked}</Mono>
        </div>
      </div>

      <Panel
        title="Register"
        hint={`${roster.length} pupils`}
        action={
          <Button
            className="bg-ink-navy hover:bg-ink-navy-soft"
            onClick={saveRegister}
            disabled={saving}
          >
            {saving ? "Saving…" : "Save register"}
          </Button>
        }
      >
        {loading ? (
          <p className="py-6 text-sm text-slate-muted">Loading pupils…</p>
        ) : roster.length === 0 ? (
          <EmptyState
            title="No pupils in this class yet"
            body="Add pupils and the daily register will build itself here."
          />
        ) : (
          <ul className="divide-y divide-hairline">
            {roster.map((p) => {
              const name = [p.first_name, p.last_name].filter(Boolean).join(" ") || "—";
              return (
                <li
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 transition-colors hover:bg-parchment/50"
                >
                  <div>
                    <p className="text-sm text-ink-navy">{name}</p>
                    <Mono className="text-xs text-slate-muted">{p.admission_no ?? "—"}</Mono>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {statuses.map((s) => {
                      const active = marks[p.id] === s.key;
                      return (
                        <button
                          key={s.key}
                          type="button"
                          onClick={() => mark(p.id, s.key, name)}
                          className={`rounded-full border px-3 py-1 text-xs transition-all duration-200 ${
                            active
                              ? chipStyles[s.key]
                              : "border-hairline bg-parchment/70 text-slate-muted hover:border-brass/50 hover:text-ink-navy"
                          }`}
                        >
                          {s.label}
                        </button>
                      );
                    })}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
      </>
      ) : null}
    </>
  );
}

const CELL: Record<string, { label: string; cls: string }> = {
  present: { label: "P", cls: "bg-emerald-100 text-emerald-700" },
  absent: { label: "A", cls: "bg-red-100 text-red-700" },
  late: { label: "L", cls: "bg-amber-100 text-amber-700" },
  excused: { label: "E", cls: "bg-slate-200 text-slate-700" },
};
const CYCLE = ["", "present", "absent", "late", "excused"];

function shiftWeek(weekStart: string, weeks: number) {
  const d = new Date(weekStart + "T00:00:00");
  d.setDate(d.getDate() + weeks * 7);
  const y = d.getFullYear();
  return `${y}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Paper-style register: pupils down the side, Monday to Friday across, one week at a time. */
function TermRegister() {
  const [weekStart, setWeekStart] = useState<string | undefined>(undefined);
  const [week, setWeek] = useState<RegisterWeek | null>(null);
  const [edits, setEdits] = useState<Record<string, Record<string, string>>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = async (ws?: string) => {
    setLoading(true);
    const r = await getRegisterServer({ data: { ...(ws ? { weekStart: ws } : {}) } }).catch(() => null);
    setLoading(false);
    if (!r || !r.ok) {
      setError(r && !r.ok ? r.error : "Could not load the register.");
      return;
    }
    setError("");
    setWeek(r.week);
    setWeekStart(r.week.weekStart);
    setEdits({});
  };
  useEffect(() => {
    void load();
  }, []);

  const stateOf = (pid: string, date: string) => edits[pid]?.[date] ?? week?.marks[pid]?.[date] ?? "";
  const cycle = (pid: string, date: string) => {
    const next = CYCLE[(CYCLE.indexOf(stateOf(pid, date)) + 1) % CYCLE.length]!;
    setEdits((e) => ({ ...e, [pid]: { ...(e[pid] ?? {}), [date]: next } }));
  };
  const markAll = (date: string) =>
    setEdits((e) => {
      const n = { ...e };
      for (const p of week?.pupils ?? []) n[p.id] = { ...(n[p.id] ?? {}), [date]: stateOf(p.id, date) || "present" };
      return n;
    });

  async function save() {
    if (!week) return;
    const days = week.days
      .filter((d) => !d.holiday)
      .map((d) => {
        const marks: Record<string, string> = {};
        for (const p of week.pupils) {
          const v = edits[p.id]?.[d.date];
          if (v) marks[p.id] = v;
        }
        return { date: d.date, marks };
      });
    setSaving(true);
    const r = await saveRegisterServer({ data: { days } }).catch(() => null);
    setSaving(false);
    if (!r || !r.ok) return toast.error(r && !r.ok ? r.error : "Could not save.");
    toast.success("Week saved", { description: "Parents can see it now." });
    await load(weekStart);
  }

  async function toggleHoliday(date: string, isHoliday: boolean) {
    const r = await setHolidayServer({ data: { date, holiday: !isHoliday, title: "Public holiday" } }).catch(() => null);
    if (!r || !r.ok) return toast.error(r && !r.ok ? r.error : "Could not update the holiday.");
    toast.success(isHoliday ? "Holiday removed" : "Marked as a public holiday");
    await load(weekStart);
  }

  if (error) return <p className="py-6 text-sm text-slate-muted">{error}</p>;
  if (!week) return <p className="py-6 text-sm text-slate-muted">{loading ? "Loading register…" : ""}</p>;

  const dirty = Object.values(edits).some((m) => Object.keys(m).length > 0);
  return (
    <Panel
      title={week.term ? `${week.term.name} ${week.term.session}` : "Register"}
      hint={week.weekNo ? `Week ${week.weekNo}` : "Set the term start date to count weeks"}
      action={
        <Button className="bg-ink-navy hover:bg-ink-navy-soft" onClick={save} disabled={saving || !dirty}>
          {saving ? "Saving…" : "Save week"}
        </Button>
      }
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <Button variant="outline" size="sm" onClick={() => void load(shiftWeek(week.weekStart, -1))}>
          ← Previous week
        </Button>
        <span className="text-xs text-slate-muted">
          {week.days[0]!.date} to {week.days[4]!.date}
        </span>
        <Button variant="outline" size="sm" onClick={() => void load(shiftWeek(week.weekStart, 1))}>
          Next week →
        </Button>
      </div>
      {!week.term?.startsOn ? (
        <Notice tone="gold">Ask the principal to set the term start date so days and weeks are counted from it.</Notice>
      ) : null}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-muted">
              <th className="sticky left-0 bg-pure-white py-2 pr-3 font-medium">Pupil</th>
              {week.days.map((d) => (
                <th key={d.date} className="px-1 py-2 text-center font-medium">
                  <div>{new Date(d.date + "T00:00:00").toLocaleDateString("en-NG", { weekday: "short", day: "numeric", month: "short" })}</div>
                  {d.holiday ? (
                    <button type="button" onClick={() => void toggleHoliday(d.date, true)} className="mt-0.5 text-[10px] text-amber-700 underline">
                      Holiday · undo
                    </button>
                  ) : (
                    <div className="mt-0.5 flex justify-center gap-2 text-[10px]">
                      <button type="button" onClick={() => markAll(d.date)} className="text-ink-navy underline">All present</button>
                      <button type="button" onClick={() => void toggleHoliday(d.date, false)} className="text-slate-muted underline">Holiday</button>
                    </div>
                  )}
                </th>
              ))}
              <th className="px-2 py-2 text-center font-medium">Term</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {week.pupils.map((p) => (
              <tr key={p.id}>
                <td className="sticky left-0 bg-pure-white py-2 pr-3">
                  <div className="text-ink-navy">{p.name}</div>
                  <div className="text-[11px] text-slate-muted">{p.admissionNo}</div>
                </td>
                {week.days.map((d) => {
                  const v = stateOf(p.id, d.date);
                  return (
                    <td key={d.date} className="px-1 py-1.5 text-center">
                      {d.holiday ? (
                        <span className="inline-block w-9 rounded-md bg-amber-50 py-1 text-[10px] text-amber-700">Hol</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => cycle(p.id, d.date)}
                          className={`size-9 rounded-md border text-xs font-semibold ${v ? CELL[v]!.cls + " border-transparent" : "border-dashed border-hairline text-slate-muted"}`}
                          aria-label={`${p.name} ${d.date}`}
                        >
                          {v ? CELL[v]!.label : "·"}
                        </button>
                      )}
                    </td>
                  );
                })}
                <td className="px-2 text-center font-mono text-xs text-ink-navy">
                  {week.totals[p.id]!.present}/{week.totals[p.id]!.total}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-slate-muted">
        Tap a box to change it: P present, A absent, L late, E excused. Weekends are skipped. The Term column shows days present out of school days so far.
      </p>
    </Panel>
  );
}
