import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { toast } from "sonner";
import { getAttendanceServer, saveAttendanceServer } from "@/lib/teacher-records.server";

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
  );
}
