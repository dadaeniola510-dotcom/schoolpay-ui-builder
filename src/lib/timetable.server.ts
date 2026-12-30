/**
 * Class timetable + exam timetable.
 *
 * Principal flow (class timetable):
 *   1. Bell schedule: assembly, lessons, short/long breaks, closing (any times).
 *   2. For each class: which subjects, which teacher, how many periods a week.
 *   3. Optional: times a teacher cannot teach.
 *   4. "Generate": clash-free timetable. Then tap any cell to adjust it.
 *
 * Safety: a teacher can never be in two classes at once. This is enforced
 * by a unique index in the database as well as by the checks here.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireAuth } from "./auth-guard.server";
import { notifyUsers } from "./messaging.server";

function svc() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  return createClient(m ? `https://${m[1]}.supabase.co` : url, key, { auth: { persistSession: false } });
}
type SB = ReturnType<typeof svc>;
type Err = { ok: false; error: string };

import { DAYS, type PeriodKind } from "./timetable-shared";

export type { PeriodKind };
export type Period = { id: string; position: number; label: string; kind: PeriodKind; startsAt: string; endsAt: string };
export type SlotRow = { id: string; classId: string; day: number; periodId: string; subjectId: string; teacherId: string | null; locked: boolean };

const hhmm = (t: string) => String(t).slice(0, 5);
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/* ------------------------------ auth ------------------------------ */

async function manager(): Promise<{ ok: true; schoolId: string; userId: string } | Err> {
  const auth = await requireAuth();
  if (!auth.ok) return auth;
  if (!auth.user.schoolId || !["owner", "principal"].includes(auth.user.role)) {
    return { ok: false, error: "Only the owner or principal can manage timetables." };
  }
  return { ok: true, schoolId: auth.user.schoolId, userId: auth.user.userId };
}

async function loadPeriods(sb: SB, schoolId: string): Promise<Period[]> {
  const { data } = await sb.from("timetable_periods").select("*").eq("school_id", schoolId).order("position");
  return (data ?? []).map((p: any) => ({
    id: p.id,
    position: p.position,
    label: p.label,
    kind: p.kind,
    startsAt: hhmm(p.starts_at),
    endsAt: hhmm(p.ends_at),
  }));
}

async function teacherNames(sb: SB, schoolId: string): Promise<{ id: string; name: string }[]> {
  const { data: roles } = await sb.from("user_roles").select("user_id").eq("school_id", schoolId).eq("role", "teacher");
  const ids = [...new Set((roles ?? []).map((r: any) => r.user_id as string))];
  if (ids.length === 0) return [];
  const { data: profs } = await sb.from("profiles").select("id,full_name,email").in("id", ids);
  return ids
    .map((id) => {
      const p: any = (profs ?? []).find((x: any) => x.id === id);
      return { id, name: (p?.full_name || p?.email || "Teacher") as string };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/* =============================== setup =============================== */

export type TimetableSetup = {
  ok: true;
  periods: Period[];
  classes: { id: string; name: string }[];
  subjects: { id: string; name: string }[];
  teachers: { id: string; name: string }[];
  classSubjects: { classId: string; subjectId: string; teacherId: string | null; periodsPerWeek: number; maxPerDay: number }[];
  unavailable: { teacherId: string; day: number; periodId: string }[];
  slotCount: number;
};

export const getTimetableSetupServer = createServerFn({ method: "POST" })
  .validator((i: Record<string, never>) => i)
  .handler(async (): Promise<TimetableSetup | Err> => {
    const g = await manager();
    if (!g.ok) return g;
    const sb = svc();
    const [periods, classes, subjects, teachers, cs, un, slots] = await Promise.all([
      loadPeriods(sb, g.schoolId),
      sb.from("classes").select("id,name").eq("school_id", g.schoolId).is("archived_at", null).order("name"),
      sb.from("subjects").select("id,name").eq("school_id", g.schoolId).order("name"),
      teacherNames(sb, g.schoolId),
      sb.from("class_subjects").select("class_id,subject_id,teacher_id,periods_per_week,max_per_day").eq("school_id", g.schoolId),
      sb.from("teacher_unavailable").select("teacher_id,day,period_id").eq("school_id", g.schoolId),
      sb.from("timetable_slots").select("id", { count: "exact", head: true }).eq("school_id", g.schoolId),
    ]);
    return {
      ok: true,
      periods,
      classes: (classes.data ?? []) as any,
      subjects: (subjects.data ?? []) as any,
      teachers,
      classSubjects: (cs.data ?? []).map((r: any) => ({
        classId: r.class_id,
        subjectId: r.subject_id,
        teacherId: r.teacher_id,
        periodsPerWeek: r.periods_per_week,
        maxPerDay: r.max_per_day,
      })),
      unavailable: (un.data ?? []).map((r: any) => ({ teacherId: r.teacher_id, day: r.day, periodId: r.period_id })),
      slotCount: slots.count ?? 0,
    };
  });

export const saveBellScheduleServer = createServerFn({ method: "POST" })
  .validator((i: { periods: { label: string; kind: PeriodKind; startsAt: string; endsAt: string }[]; confirmReset?: boolean }) => i)
  .handler(async ({ data }): Promise<{ ok: true } | Err> => {
    const g = await manager();
    if (!g.ok) return g;
    const rows = data.periods ?? [];
    if (rows.length === 0 || rows.length > 30) return { ok: false, error: "Add between 1 and 30 rows." };
    if (!rows.some((r) => r.kind === "lesson")) return { ok: false, error: "Add at least one lesson period." };
    const kinds = ["lesson", "short_break", "long_break", "assembly", "closing"];
    let prevEnd = "";
    for (const [i, r] of rows.entries()) {
      if (!kinds.includes(r.kind)) return { ok: false, error: `Row ${i + 1}: unknown type.` };
      if (!r.label.trim()) return { ok: false, error: `Row ${i + 1}: give it a name.` };
      if (!TIME_RE.test(r.startsAt) || !TIME_RE.test(r.endsAt)) return { ok: false, error: `Row ${i + 1}: use a time like 08:00.` };
      if (r.endsAt <= r.startsAt) return { ok: false, error: `Row ${i + 1} (${r.label}): it must end after it starts.` };
      if (prevEnd && r.startsAt < prevEnd) return { ok: false, error: `Row ${i + 1} (${r.label}) starts before the one above it ends.` };
      prevEnd = r.endsAt;
    }
    const sb = svc();
    const { count } = await sb.from("timetable_slots").select("id", { count: "exact", head: true }).eq("school_id", g.schoolId);
    if ((count ?? 0) > 0 && !data.confirmReset) {
      return { ok: false, error: "Changing the day clears the current timetable. Confirm to continue." };
    }
    await sb.from("timetable_periods").delete().eq("school_id", g.schoolId);
    const { error } = await sb.from("timetable_periods").insert(
      rows.map((r, i) => ({
        school_id: g.schoolId,
        position: i + 1,
        label: r.label.trim().slice(0, 40),
        kind: r.kind,
        starts_at: r.startsAt,
        ends_at: r.endsAt,
      })),
    );
    return error ? { ok: false, error: "Could not save the day. Try again." } : { ok: true };
  });

export const saveClassSubjectsServer = createServerFn({ method: "POST" })
  .validator(
    (i: {
      classId: string;
      rows: { subjectId: string; teacherId: string | null; periodsPerWeek: number; maxPerDay: number }[];
      copyToClassIds?: string[];
    }) => i,
  )
  .handler(async ({ data }): Promise<{ ok: true } | Err> => {
    const g = await manager();
    if (!g.ok) return g;
    const sb = svc();
    const periods = await loadPeriods(sb, g.schoolId);
    const cells = periods.filter((p) => p.kind === "lesson").length * DAYS.length;
    const total = data.rows.reduce((s, r) => s + r.periodsPerWeek, 0);
    if (cells === 0) return { ok: false, error: "Set up the school day first." };
    if (total > cells) return { ok: false, error: `That is ${total} periods a week but the day only has ${cells} lesson slots. Reduce some subjects.` };
    const seen = new Set<string>();
    for (const r of data.rows) {
      if (seen.has(r.subjectId)) return { ok: false, error: "A subject is listed twice." };
      seen.add(r.subjectId);
      if (!(r.periodsPerWeek >= 1 && r.periodsPerWeek <= 15)) return { ok: false, error: "Periods a week must be 1 to 15." };
    }
    const targets = [data.classId, ...(data.copyToClassIds ?? []).filter((c) => c !== data.classId)];
    const { data: owned } = await sb.from("classes").select("id").eq("school_id", g.schoolId).in("id", targets);
    if ((owned?.length ?? 0) !== targets.length) return { ok: false, error: "Class not found." };
    const teacherIds = [...new Set(data.rows.map((r) => r.teacherId).filter(Boolean) as string[])];
    if (teacherIds.length) {
      const valid = new Set((await teacherNames(sb, g.schoolId)).map((t) => t.id));
      if (teacherIds.some((t) => !valid.has(t))) return { ok: false, error: "Pick teachers from your school's list." };
    }
    const subjIds = data.rows.map((r) => r.subjectId);
    if (subjIds.length) {
      const { data: s } = await sb.from("subjects").select("id").eq("school_id", g.schoolId).in("id", subjIds);
      if ((s?.length ?? 0) !== subjIds.length) return { ok: false, error: "Subject not found." };
    }
    for (const cid of targets) {
      await sb.from("class_subjects").delete().eq("class_id", cid);
      if (data.rows.length) {
        const { error } = await sb.from("class_subjects").insert(
          data.rows.map((r) => ({
            school_id: g.schoolId,
            class_id: cid,
            subject_id: r.subjectId,
            teacher_id: r.teacherId,
            periods_per_week: r.periodsPerWeek,
            max_per_day: r.maxPerDay,
          })),
        );
        if (error) return { ok: false, error: "Could not save subjects." };
      }
    }
    return { ok: true };
  });

export const saveTeacherUnavailableServer = createServerFn({ method: "POST" })
  .validator((i: { teacherId: string; cells: { day: number; periodId: string }[] }) => i)
  .handler(async ({ data }): Promise<{ ok: true } | Err> => {
    const g = await manager();
    if (!g.ok) return g;
    const sb = svc();
    const teachers = await teacherNames(sb, g.schoolId);
    if (!teachers.some((t) => t.id === data.teacherId)) return { ok: false, error: "Teacher not found." };
    const periods = await loadPeriods(sb, g.schoolId);
    const lessonIds = new Set(periods.filter((p) => p.kind === "lesson").map((p) => p.id));
    const cells = data.cells.filter((c) => lessonIds.has(c.periodId) && c.day >= 1 && c.day <= 5);
    await sb.from("teacher_unavailable").delete().eq("teacher_id", data.teacherId).eq("school_id", g.schoolId);
    if (cells.length) {
      const { error } = await sb
        .from("teacher_unavailable")
        .insert(cells.map((c) => ({ school_id: g.schoolId, teacher_id: data.teacherId, day: c.day, period_id: c.periodId })));
      if (error) return { ok: false, error: "Could not save." };
    }
    return { ok: true };
  });

/* ============================ generation ============================ */

type Need = { classId: string; className: string; subjectId: string; subjectName: string; teacherId: string | null; n: number; maxPerDay: number; core: boolean };

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const isCore = (name: string) => /math|english|physics|chemistry|biology|science/i.test(name);

export type GenerateResult =
  | {
      ok: true;
      placed: number;
      total: number;
      unplaced: { className: string; subject: string; missing: number }[];
    }
  | Err;

export const generateTimetableServer = createServerFn({ method: "POST" })
  .validator((i: { classIds?: string[] }) => i)
  .handler(async ({ data }): Promise<GenerateResult> => {
    const g = await manager();
    if (!g.ok) return g;
    const sb = svc();
    const periods = await loadPeriods(sb, g.schoolId);
    const lessons = periods.filter((p) => p.kind === "lesson");
    if (lessons.length === 0) return { ok: false, error: "Set up the school day first." };

    const [classesQ, subjQ, csQ, unQ, slotsQ] = await Promise.all([
      sb.from("classes").select("id,name").eq("school_id", g.schoolId).is("archived_at", null),
      sb.from("subjects").select("id,name").eq("school_id", g.schoolId),
      sb.from("class_subjects").select("class_id,subject_id,teacher_id,periods_per_week,max_per_day").eq("school_id", g.schoolId),
      sb.from("teacher_unavailable").select("teacher_id,day,period_id").eq("school_id", g.schoolId),
      sb.from("timetable_slots").select("id,class_id,day,period_id,subject_id,teacher_id,locked").eq("school_id", g.schoolId),
    ]);
    const className = new Map((classesQ.data ?? []).map((c: any) => [c.id as string, c.name as string]));
    const subjName = new Map((subjQ.data ?? []).map((s: any) => [s.id as string, s.name as string]));
    const withSubjects = new Set((csQ.data ?? []).map((r: any) => r.class_id as string));
    const targets = new Set((data.classIds?.length ? data.classIds : [...withSubjects]).filter((c) => className.has(c) && withSubjects.has(c)));
    if (targets.size === 0) return { ok: false, error: "Add subjects to at least one class first." };

    const existing = (slotsQ.data ?? []) as any[];
    // Slots we keep: every slot of classes we are not regenerating, plus locked ones of the rest.
    const kept = existing.filter((s) => !targets.has(s.class_id) || s.locked);
    const classBusy = new Set<string>(kept.map((s) => `${s.class_id}|${s.day}|${s.period_id}`));
    const teacherBusy = new Set<string>(kept.filter((s) => s.teacher_id).map((s) => `${s.teacher_id}|${s.day}|${s.period_id}`));
    const unavailable = new Set<string>((unQ.data ?? []).map((u: any) => `${u.teacher_id}|${u.day}|${u.period_id}`));

    // What still needs placing (locked slots already count towards a subject's total).
    const needs: Need[] = [];
    for (const r of (csQ.data ?? []) as any[]) {
      if (!targets.has(r.class_id)) continue;
      const have = kept.filter((s) => s.class_id === r.class_id && s.subject_id === r.subject_id).length;
      const n = r.periods_per_week - have;
      if (n <= 0) continue;
      const nm = subjName.get(r.subject_id) ?? "Subject";
      needs.push({
        classId: r.class_id,
        className: className.get(r.class_id) ?? "Class",
        subjectId: r.subject_id,
        subjectName: nm,
        teacherId: r.teacher_id,
        n,
        maxPerDay: r.max_per_day,
        core: isCore(nm),
      });
    }
    const totalWanted = needs.reduce((s, n) => s + n.n, 0);

    const half = Math.ceil(lessons.length / 2);
    type Placement = { classId: string; day: number; periodId: string; subjectId: string; teacherId: string | null };

    function attempt(seed: number): { placed: Placement[]; missing: Map<string, number> } {
      const rnd = mulberry(seed);
      const cB = new Set(classBusy);
      const tB = new Set(teacherBusy);
      const placed: Placement[] = [];
      const missing = new Map<string, number>();
      const perDay = new Map<string, number>(); // class|subject|day
      const classDay = new Map<string, number>(); // class|day
      const teacherDay = new Map<string, number>(); // teacher|day

      // Teachers with the most lessons go first: they are the hardest to fit.
      const teacherLoad = new Map<string, number>();
      for (const n of needs) if (n.teacherId) teacherLoad.set(n.teacherId, (teacherLoad.get(n.teacherId) ?? 0) + n.n);
      const order = [...needs].sort(
        (a, b) =>
          (teacherLoad.get(b.teacherId ?? "") ?? 0) - (teacherLoad.get(a.teacherId ?? "") ?? 0) + (rnd() - 0.5) * 6 + (b.n - a.n) * 0.5,
      );

      for (const need of order) {
        for (let k = 0; k < need.n; k++) {
          let best: { day: number; pid: string; score: number } | null = null;
          for (const d of DAYS) {
            const sameDay = perDay.get(`${need.classId}|${need.subjectId}|${d.n}`) ?? 0;
            if (sameDay >= need.maxPerDay) continue;
            for (const [pi, p] of lessons.entries()) {
              if (cB.has(`${need.classId}|${d.n}|${p.id}`)) continue;
              if (need.teacherId) {
                if (tB.has(`${need.teacherId}|${d.n}|${p.id}`)) continue;
                if (unavailable.has(`${need.teacherId}|${d.n}|${p.id}`)) continue;
              }
              let score = sameDay * 100;
              // Spread a subject over the week: avoid days next to a day it already has.
              for (const dd of [d.n - 1, d.n + 1]) score += (perDay.get(`${need.classId}|${need.subjectId}|${dd}`) ?? 0) * 6;
              // Core subjects like the morning; others take the afternoon.
              score += need.core ? (pi >= half ? 8 + pi : 0) : pi < 2 ? 5 : 0;
              // Even out the days.
              score += (classDay.get(`${need.classId}|${d.n}`) ?? 0) * 2;
              if (need.teacherId) score += (teacherDay.get(`${need.teacherId}|${d.n}`) ?? 0) * 2;
              score += rnd() * 4;
              if (!best || score < best.score) best = { day: d.n, pid: p.id, score };
            }
          }
          if (!best) {
            missing.set(`${need.classId}|${need.subjectId}`, (missing.get(`${need.classId}|${need.subjectId}`) ?? 0) + 1);
            continue;
          }
          cB.add(`${need.classId}|${best.day}|${best.pid}`);
          if (need.teacherId) {
            tB.add(`${need.teacherId}|${best.day}|${best.pid}`);
            teacherDay.set(`${need.teacherId}|${best.day}`, (teacherDay.get(`${need.teacherId}|${best.day}`) ?? 0) + 1);
          }
          const pk = `${need.classId}|${need.subjectId}|${best.day}`;
          perDay.set(pk, (perDay.get(pk) ?? 0) + 1);
          classDay.set(`${need.classId}|${best.day}`, (classDay.get(`${need.classId}|${best.day}`) ?? 0) + 1);
          placed.push({ classId: need.classId, day: best.day, periodId: best.pid, subjectId: need.subjectId, teacherId: need.teacherId });
        }
      }
      return { placed, missing };
    }

    let best = attempt(1);
    const started = Date.now();
    for (let s = 2; s <= 60 && best.missing.size > 0 && Date.now() - started < 2500; s++) {
      const a = attempt(s * 7919);
      if (a.placed.length > best.placed.length) best = a;
    }

    // Save: drop the old unlocked slots of the target classes, insert the new ones.
    const delIds = existing.filter((s) => targets.has(s.class_id) && !s.locked).map((s) => s.id as string);
    for (let i = 0; i < delIds.length; i += 200) await sb.from("timetable_slots").delete().in("id", delIds.slice(i, i + 200));
    for (let i = 0; i < best.placed.length; i += 200) {
      const chunk = best.placed.slice(i, i + 200).map((p) => ({
        school_id: g.schoolId,
        class_id: p.classId,
        day: p.day,
        period_id: p.periodId,
        subject_id: p.subjectId,
        teacher_id: p.teacherId,
        locked: false,
      }));
      const { error } = await sb.from("timetable_slots").insert(chunk);
      if (error) return { ok: false, error: "Could not save the timetable. Please try again." };
    }
    await sb.from("audit_log").insert({
      actor: g.userId,
      school_id: g.schoolId,
      action: "timetable_generated",
      entity: "timetable",
      entity_id: null,
      meta: { classes: targets.size, placed: best.placed.length, wanted: totalWanted },
    });

    const unplaced = [...best.missing.entries()].map(([k, missing]) => {
      const [cid, sid] = k.split("|");
      return { className: className.get(cid!) ?? "Class", subject: subjName.get(sid!) ?? "Subject", missing };
    });
    return { ok: true, placed: best.placed.length, total: totalWanted, unplaced };
  });

/* ============================ viewing / editing ============================ */

export type TimetableView = {
  classId: string;
  className: string;
  slots: { day: number; periodId: string; subjectName: string; teacherName: string | null; subjectId: string; teacherId: string | null; locked: boolean; className?: string }[];
};

async function buildViews(sb: SB, schoolId: string, slots: any[], classIds: string[]): Promise<TimetableView[]> {
  const subjectIds = [...new Set(slots.map((s) => s.subject_id as string))];
  const teacherIds = [...new Set(slots.map((s) => s.teacher_id as string).filter(Boolean))];
  const [cls, subs, teachers] = await Promise.all([
    sb.from("classes").select("id,name").eq("school_id", schoolId).in("id", classIds.length ? classIds : ["00000000-0000-0000-0000-000000000000"]),
    subjectIds.length ? sb.from("subjects").select("id,name").in("id", subjectIds) : Promise.resolve({ data: [] as any[] }),
    teacherIds.length ? sb.from("profiles").select("id,full_name,email").in("id", teacherIds) : Promise.resolve({ data: [] as any[] }),
  ]);
  const cn = new Map((cls.data ?? []).map((c: any) => [c.id as string, c.name as string]));
  const sn = new Map((subs.data ?? []).map((s: any) => [s.id as string, s.name as string]));
  const tn = new Map((teachers.data ?? []).map((t: any) => [t.id as string, (t.full_name || t.email || "Teacher") as string]));
  return classIds.map((cid) => ({
    classId: cid,
    className: cn.get(cid) ?? "Class",
    slots: slots
      .filter((s) => s.class_id === cid)
      .map((s) => ({
        day: s.day,
        periodId: s.period_id,
        subjectId: s.subject_id,
        subjectName: sn.get(s.subject_id) ?? "Subject",
        teacherId: s.teacher_id ?? null,
        teacherName: s.teacher_id ? tn.get(s.teacher_id) ?? null : null,
        locked: !!s.locked,
      })),
  }));
}

/** Principal/owner: any class. */
export const getClassTimetableServer = createServerFn({ method: "POST" })
  .validator((i: { classId: string }) => i)
  .handler(async ({ data }): Promise<{ ok: true; periods: Period[]; view: TimetableView } | Err> => {
    const g = await manager();
    if (!g.ok) return g;
    const sb = svc();
    const [periods, slots] = await Promise.all([
      loadPeriods(sb, g.schoolId),
      sb.from("timetable_slots").select("*").eq("school_id", g.schoolId).eq("class_id", data.classId),
    ]);
    const [view] = await buildViews(sb, g.schoolId, slots.data ?? [], [data.classId]);
    return { ok: true, periods, view: view! };
  });

/** Teacher: everything they teach, shown as one weekly grid. */
export const getMyTeachingTimetableServer = createServerFn({ method: "POST" })
  .validator((i: Record<string, never>) => i)
  .handler(
    async (): Promise<
      { ok: true; periods: Period[]; cells: { day: number; periodId: string; className: string; subjectName: string }[] } | Err
    > => {
      const auth = await requireAuth();
      if (!auth.ok) return auth;
      if (!auth.user.schoolId) return { ok: false, error: "No school." };
      const sb = svc();
      const [periods, slots] = await Promise.all([
        loadPeriods(sb, auth.user.schoolId),
        sb.from("timetable_slots").select("*").eq("school_id", auth.user.schoolId).eq("teacher_id", auth.user.userId),
      ]);
      const rows = slots.data ?? [];
      const classIds = [...new Set(rows.map((r: any) => r.class_id as string))];
      const views = await buildViews(sb, auth.user.schoolId, rows, classIds);
      const cells = views.flatMap((v) => v.slots.map((s) => ({ day: s.day, periodId: s.periodId, className: v.className, subjectName: s.subjectName })));
      return { ok: true, periods, cells };
    },
  );

/** Parent (each child's class) or student (own class). */
export const getMyChildrenTimetablesServer = createServerFn({ method: "POST" })
  .validator((i: Record<string, never>) => i)
  .handler(async (): Promise<{ ok: true; periods: Period[]; views: TimetableView[] } | Err> => {
    const auth = await requireAuth();
    if (!auth.ok) return auth;
    const sb = svc();
    const col = auth.user.role === "parent" ? "parent_id" : auth.user.role === "student" ? "student_user_id" : null;
    if (!col) return { ok: false, error: "Not available for this account." };
    const { data: pupils } = await sb.from("pupils").select("class_id,school_id").eq(col, auth.user.userId).not("class_id", "is", null);
    const rows = pupils ?? [];
    if (rows.length === 0) return { ok: true, periods: [], views: [] };
    const schoolId = (rows[0] as any).school_id as string;
    const classIds = [...new Set(rows.filter((r: any) => r.school_id === schoolId).map((r: any) => r.class_id as string))];
    const [periods, slots] = await Promise.all([
      loadPeriods(sb, schoolId),
      sb.from("timetable_slots").select("*").eq("school_id", schoolId).in("class_id", classIds),
    ]);
    return { ok: true, periods, views: await buildViews(sb, schoolId, slots.data ?? [], classIds) };
  });

/** Tap a cell to change it. `subjectId: null` empties it. */
export const setSlotServer = createServerFn({ method: "POST" })
  .validator((i: { classId: string; day: number; periodId: string; subjectId: string | null; force?: boolean }) => i)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string; canForce?: boolean }> => {
    const g = await manager();
    if (!g.ok) return g;
    const sb = svc();
    const { data: period } = await sb.from("timetable_periods").select("id,kind").eq("id", data.periodId).eq("school_id", g.schoolId).maybeSingle();
    if (!period || period.kind !== "lesson") return { ok: false, error: "That is not a lesson period." };
    const { data: cls } = await sb.from("classes").select("id").eq("id", data.classId).eq("school_id", g.schoolId).maybeSingle();
    if (!cls) return { ok: false, error: "Class not found." };

    const clearCell = () => sb.from("timetable_slots").delete().eq("class_id", data.classId).eq("day", data.day).eq("period_id", data.periodId);
    if (!data.subjectId) {
      await clearCell();
      return { ok: true };
    }

    const { data: cs } = await sb
      .from("class_subjects")
      .select("teacher_id")
      .eq("class_id", data.classId)
      .eq("subject_id", data.subjectId)
      .maybeSingle();
    if (!cs) return { ok: false, error: "That subject is not set up for this class yet." };
    const teacherId = (cs.teacher_id as string | null) ?? null;

    if (teacherId) {
      const { data: clash } = await sb
        .from("timetable_slots")
        .select("class_id")
        .eq("teacher_id", teacherId)
        .eq("day", data.day)
        .eq("period_id", data.periodId)
        .neq("class_id", data.classId)
        .maybeSingle();
      if (clash) {
        const { data: other } = await sb.from("classes").select("name").eq("id", clash.class_id).maybeSingle();
        return { ok: false, error: `That teacher is already teaching ${other?.name ?? "another class"} at that time.` };
      }
      if (!data.force) {
        const { data: un } = await sb
          .from("teacher_unavailable")
          .select("id")
          .eq("teacher_id", teacherId)
          .eq("day", data.day)
          .eq("period_id", data.periodId)
          .maybeSingle();
        if (un) return { ok: false, canForce: true, error: "That teacher marked this time as not available." };
      }
    }
    await clearCell(); // only now that the change is allowed
    const { error } = await sb.from("timetable_slots").insert({
      school_id: g.schoolId,
      class_id: data.classId,
      day: data.day,
      period_id: data.periodId,
      subject_id: data.subjectId,
      teacher_id: teacherId,
      locked: true, // a hand-made change survives "Generate again"
    });
    return error ? { ok: false, error: "Could not save that change." } : { ok: true };
  });

export const clearTimetableServer = createServerFn({ method: "POST" })
  .validator((i: { classId?: string; keepLocked?: boolean }) => i)
  .handler(async ({ data }): Promise<{ ok: true } | Err> => {
    const g = await manager();
    if (!g.ok) return g;
    let q = svc().from("timetable_slots").delete().eq("school_id", g.schoolId);
    if (data.classId) q = q.eq("class_id", data.classId);
    if (data.keepLocked) q = q.eq("locked", false);
    const { error } = await q;
    return error ? { ok: false, error: "Could not clear." } : { ok: true };
  });

/* ============================== exam timetable ============================== */

export type ExamTimetableHeader = { id: string; title: string; startsOn: string; endsOn: string; status: "draft" | "published"; entries: number };
export type ExamEntry = {
  id: string;
  classId: string;
  className: string;
  subjectId: string;
  subjectName: string;
  date: string;
  session: "morning" | "afternoon";
  startsAt: string;
  endsAt: string;
};

export const listExamTimetablesServer = createServerFn({ method: "POST" })
  .validator((i: Record<string, never>) => i)
  .handler(async (): Promise<{ ok: true; items: ExamTimetableHeader[] } | Err> => {
    const g = await manager();
    if (!g.ok) return g;
    const sb = svc();
    const { data } = await sb.from("exam_timetables").select("*").eq("school_id", g.schoolId).order("created_at", { ascending: false });
    const ids = (data ?? []).map((d: any) => d.id as string);
    const counts = new Map<string, number>();
    if (ids.length) {
      const { data: e } = await sb.from("exam_timetable_entries").select("timetable_id").in("timetable_id", ids);
      for (const r of e ?? []) counts.set((r as any).timetable_id, (counts.get((r as any).timetable_id) ?? 0) + 1);
    }
    return {
      ok: true,
      items: (data ?? []).map((d: any) => ({
        id: d.id,
        title: d.title,
        startsOn: d.starts_on,
        endsOn: d.ends_on,
        status: d.status,
        entries: counts.get(d.id) ?? 0,
      })),
    };
  });

async function loadEntries(sb: SB, timetableId: string): Promise<ExamEntry[]> {
  const { data } = await sb.from("exam_timetable_entries").select("*").eq("timetable_id", timetableId).order("exam_date").order("starts_at");
  const rows = data ?? [];
  const cids = [...new Set(rows.map((r: any) => r.class_id as string))];
  const sids = [...new Set(rows.map((r: any) => r.subject_id as string))];
  const [c, s] = await Promise.all([
    cids.length ? sb.from("classes").select("id,name").in("id", cids) : Promise.resolve({ data: [] as any[] }),
    sids.length ? sb.from("subjects").select("id,name").in("id", sids) : Promise.resolve({ data: [] as any[] }),
  ]);
  const cn = new Map((c.data ?? []).map((x: any) => [x.id as string, x.name as string]));
  const sn = new Map((s.data ?? []).map((x: any) => [x.id as string, x.name as string]));
  return rows.map((r: any) => ({
    id: r.id,
    classId: r.class_id,
    className: cn.get(r.class_id) ?? "Class",
    subjectId: r.subject_id,
    subjectName: sn.get(r.subject_id) ?? "Subject",
    date: r.exam_date,
    session: r.session,
    startsAt: hhmm(r.starts_at),
    endsAt: hhmm(r.ends_at),
  }));
}

export const getExamTimetableServer = createServerFn({ method: "POST" })
  .validator((i: { id: string }) => i)
  .handler(async ({ data }): Promise<{ ok: true; header: ExamTimetableHeader; entries: ExamEntry[] } | Err> => {
    const g = await manager();
    if (!g.ok) return g;
    const sb = svc();
    const { data: h } = await sb.from("exam_timetables").select("*").eq("id", data.id).eq("school_id", g.schoolId).maybeSingle();
    if (!h) return { ok: false, error: "Timetable not found." };
    const entries = await loadEntries(sb, h.id);
    return { ok: true, header: { id: h.id, title: h.title, startsOn: h.starts_on, endsOn: h.ends_on, status: h.status, entries: entries.length }, entries };
  });

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
function weekdaysBetween(from: string, to: string, skip: Set<string>): string[] {
  const out: string[] = [];
  const d = new Date(`${from}T12:00:00Z`);
  const end = new Date(`${to}T12:00:00Z`);
  while (d <= end && out.length < 120) {
    const dow = d.getUTCDay();
    const iso = d.toISOString().slice(0, 10);
    if (dow >= 1 && dow <= 5 && !skip.has(iso)) out.push(iso);
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

export type ExamGenInput = {
  title: string;
  startsOn: string;
  endsOn: string;
  /** Papers per day per class: 1 or 2. */
  papersPerDay: 1 | 2;
  morning: { startsAt: string; endsAt: string };
  afternoon: { startsAt: string; endsAt: string };
  classIds: string[];
  skipDates?: string[];
};

export const generateExamTimetableServer = createServerFn({ method: "POST" })
  .validator((i: ExamGenInput) => i)
  .handler(async ({ data }): Promise<{ ok: true; id: string; papers: number } | Err> => {
    const g = await manager();
    if (!g.ok) return g;
    const title = data.title.trim().slice(0, 80);
    if (!title) return { ok: false, error: "Give the exam timetable a name." };
    if (!DATE_RE.test(data.startsOn) || !DATE_RE.test(data.endsOn) || data.endsOn < data.startsOn) {
      return { ok: false, error: "Choose a start date and an end date after it." };
    }
    for (const t of [data.morning.startsAt, data.morning.endsAt, data.afternoon.startsAt, data.afternoon.endsAt]) {
      if (!TIME_RE.test(t)) return { ok: false, error: "Use times like 08:30." };
    }
    if (data.morning.endsAt <= data.morning.startsAt) return { ok: false, error: "The morning paper must end after it starts." };
    if (data.papersPerDay === 2 && (data.afternoon.endsAt <= data.afternoon.startsAt || data.afternoon.startsAt < data.morning.endsAt)) {
      return { ok: false, error: "The second paper must start after the first one ends." };
    }
    if (data.classIds.length === 0) return { ok: false, error: "Choose at least one class." };

    const sb = svc();
    const [cls, csQ, allSubj] = await Promise.all([
      sb.from("classes").select("id,name").eq("school_id", g.schoolId).in("id", data.classIds),
      sb.from("class_subjects").select("class_id,subject_id").eq("school_id", g.schoolId).in("class_id", data.classIds),
      sb.from("subjects").select("id,name").eq("school_id", g.schoolId),
    ]);
    if ((cls.data?.length ?? 0) !== data.classIds.length) return { ok: false, error: "Class not found." };
    const sname = new Map((allSubj.data ?? []).map((s: any) => [s.id as string, s.name as string]));
    const bySubjects = new Map<string, string[]>();
    for (const r of (csQ.data ?? []) as any[]) bySubjects.set(r.class_id, [...(bySubjects.get(r.class_id) ?? []), r.subject_id]);
    const missing = (cls.data ?? []).filter((c: any) => !(bySubjects.get(c.id)?.length));
    if (missing.length) {
      return { ok: false, error: `Add subjects to ${missing.map((c: any) => c.name).join(", ")} first (Timetable → Classes & subjects).` };
    }

    const days = weekdaysBetween(data.startsOn, data.endsOn, new Set(data.skipDates ?? []));
    const sessions: ("morning" | "afternoon")[] = data.papersPerDay === 2 ? ["morning", "afternoon"] : ["morning"];
    const slots = days.flatMap((d) => sessions.map((s) => ({ date: d, session: s })));
    const most = Math.max(...[...bySubjects.values()].map((v) => v.length));
    if (slots.length < most) {
      return {
        ok: false,
        error: `You need ${most} exam slots for the class with the most subjects, but these dates only give ${slots.length}. Add more days or allow two papers a day.`,
      };
    }

    const entries: any[] = [];
    let ci = 0;
    for (const c of (cls.data ?? []) as any[]) {
      const subs = [...(bySubjects.get(c.id) ?? [])].sort((a, b) => {
        const ac = isCore(sname.get(a) ?? "") ? 0 : 1;
        const bc = isCore(sname.get(b) ?? "") ? 0 : 1;
        return ac - bc || (sname.get(a) ?? "").localeCompare(sname.get(b) ?? "");
      });
      // Core papers first, then the rest. Rotate the order per class so classes sit
      // different papers on the same day (halls and invigilators are easier to cover).
      const core = subs.filter((s) => isCore(sname.get(s) ?? ""));
      const rest = subs.filter((s) => !isCore(sname.get(s) ?? ""));
      const rot = rest.length ? ci % rest.length : 0;
      const ordered = [...core, ...rest.slice(rot), ...rest.slice(0, rot)];
      // Spread over the available days instead of squeezing into the first ones.
      const step = ordered.length > 0 ? slots.length / ordered.length : 1;
      const used = new Set<number>();
      ordered.forEach((sid, i) => {
        let idx = Math.min(slots.length - 1, Math.floor(i * step));
        while (used.has(idx) && idx < slots.length - 1) idx++;
        while (used.has(idx) && idx > 0) idx--;
        used.add(idx);
        const slot = slots[idx]!;
        const t = slot.session === "morning" ? data.morning : data.afternoon;
        entries.push({
          school_id: g.schoolId,
          class_id: c.id,
          subject_id: sid,
          exam_date: slot.date,
          session: slot.session,
          starts_at: t.startsAt,
          ends_at: t.endsAt,
        });
      });
      ci++;
    }

    const { data: header, error: hErr } = await sb
      .from("exam_timetables")
      .insert({ school_id: g.schoolId, title, starts_on: data.startsOn, ends_on: data.endsOn, status: "draft", created_by: g.userId })
      .select("id")
      .single();
    if (hErr || !header) return { ok: false, error: "Could not create the timetable." };
    for (let i = 0; i < entries.length; i += 200) {
      const { error } = await sb.from("exam_timetable_entries").insert(entries.slice(i, i + 200).map((e) => ({ ...e, timetable_id: header.id })));
      if (error) {
        await sb.from("exam_timetables").delete().eq("id", header.id);
        return { ok: false, error: "Could not save the papers. Please try again." };
      }
    }
    return { ok: true, id: header.id, papers: entries.length };
  });

export const updateExamEntryServer = createServerFn({ method: "POST" })
  .validator((i: { entryId: string; date: string; session: "morning" | "afternoon"; startsAt?: string; endsAt?: string }) => i)
  .handler(async ({ data }): Promise<{ ok: true } | Err> => {
    const g = await manager();
    if (!g.ok) return g;
    if (!DATE_RE.test(data.date)) return { ok: false, error: "Choose a date." };
    const sb = svc();
    const { data: e } = await sb.from("exam_timetable_entries").select("*").eq("id", data.entryId).eq("school_id", g.schoolId).maybeSingle();
    if (!e) return { ok: false, error: "Paper not found." };
    const { data: clash } = await sb
      .from("exam_timetable_entries")
      .select("id")
      .eq("timetable_id", e.timetable_id)
      .eq("class_id", e.class_id)
      .eq("exam_date", data.date)
      .eq("session", data.session)
      .neq("id", e.id)
      .maybeSingle();
    if (clash) return { ok: false, error: "That class already has a paper at that time." };
    const patch: Record<string, unknown> = { exam_date: data.date, session: data.session };
    if (data.startsAt && data.endsAt) {
      if (!TIME_RE.test(data.startsAt) || !TIME_RE.test(data.endsAt) || data.endsAt <= data.startsAt) return { ok: false, error: "Check the times." };
      patch["starts_at"] = data.startsAt;
      patch["ends_at"] = data.endsAt;
    }
    const { error } = await sb.from("exam_timetable_entries").update(patch).eq("id", e.id);
    return error ? { ok: false, error: "Could not save." } : { ok: true };
  });

export const publishExamTimetableServer = createServerFn({ method: "POST" })
  .validator((i: { id: string }) => i)
  .handler(async ({ data }): Promise<{ ok: true; notified: number } | Err> => {
    const g = await manager();
    if (!g.ok) return g;
    const sb = svc();
    const { data: h } = await sb.from("exam_timetables").select("*").eq("id", data.id).eq("school_id", g.schoolId).maybeSingle();
    if (!h) return { ok: false, error: "Timetable not found." };
    const entries = await loadEntries(sb, h.id);
    if (entries.length === 0) return { ok: false, error: "There are no papers in this timetable." };
    await sb.from("exam_timetables").update({ status: "published", published_at: new Date().toISOString() }).eq("id", h.id);

    // Two calendar markers so the school calendar shows when exams run (once).
    const first = entries[0]!.date;
    const last = entries[entries.length - 1]!.date;
    const { data: had } = await sb.from("calendar_events").select("id").eq("school_id", g.schoolId).eq("title", `${h.title} begins`).limit(1);
    if (!had?.length) {
      await sb.from("calendar_events").insert([
        { school_id: g.schoolId, title: `${h.title} begins`, type: "Exam", description: "See the exam timetable for each class.", starts_at: `${first}T08:00:00+01:00`, ends_at: null, created_by: g.userId },
        { school_id: g.schoolId, title: `${h.title} ends`, type: "Exam", description: null, starts_at: `${last}T14:00:00+01:00`, ends_at: null, created_by: g.userId },
      ]);
    }

    // Free in-app notice to everyone it concerns.
    const classIds = [...new Set(entries.map((e) => e.classId))];
    const [pup, staff] = await Promise.all([
      sb.from("pupils").select("parent_id,student_user_id").eq("school_id", g.schoolId).in("class_id", classIds),
      sb.from("user_roles").select("user_id").eq("school_id", g.schoolId).in("role", ["teacher", "principal"]),
    ]);
    const userIds = [
      ...(pup.data ?? []).flatMap((p: any) => [p.parent_id, p.student_user_id].filter(Boolean) as string[]),
      ...(staff.data ?? []).map((s: any) => s.user_id as string),
    ];
    const uniq = [...new Set(userIds)];
    await notifyUsers({
      schoolId: g.schoolId,
      userIds: uniq,
      category: "announcement",
      title: `${h.title} timetable is out`,
      body: `Exams run from ${first} to ${last}. Open the timetable to see each paper.`,
      dedupeKey: `examtt:${h.id}`,
    });
    await sb.from("audit_log").insert({ actor: g.userId, school_id: g.schoolId, action: "exam_timetable_published", entity: "exam_timetable", entity_id: h.id, meta: { papers: entries.length } });
    return { ok: true, notified: uniq.length };
  });

export const deleteExamTimetableServer = createServerFn({ method: "POST" })
  .validator((i: { id: string }) => i)
  .handler(async ({ data }): Promise<{ ok: true } | Err> => {
    const g = await manager();
    if (!g.ok) return g;
    const { error } = await svc().from("exam_timetables").delete().eq("id", data.id).eq("school_id", g.schoolId);
    return error ? { ok: false, error: "Could not delete." } : { ok: true };
  });

/** Published exam timetables for whoever is logged in (teacher: whole school; parent/student: their class). */
export const getMyExamTimetableServer = createServerFn({ method: "POST" })
  .validator((i: Record<string, never>) => i)
  .handler(async (): Promise<{ ok: true; items: { title: string; entries: ExamEntry[] }[] } | Err> => {
    const auth = await requireAuth();
    if (!auth.ok) return auth;
    const sb = svc();
    let schoolId = auth.user.schoolId;
    let classIds: string[] | null = null; // null = everything in the school
    if (auth.user.role === "parent" || auth.user.role === "student") {
      const col = auth.user.role === "parent" ? "parent_id" : "student_user_id";
      const { data: pupils } = await sb.from("pupils").select("class_id,school_id").eq(col, auth.user.userId).not("class_id", "is", null);
      if (!pupils?.length) return { ok: true, items: [] };
      schoolId = (pupils[0] as any).school_id;
      classIds = [...new Set(pupils.map((p: any) => p.class_id as string))];
    }
    if (!schoolId) return { ok: true, items: [] };
    const { data: heads } = await sb.from("exam_timetables").select("id,title").eq("school_id", schoolId).eq("status", "published").order("starts_on", { ascending: false }).limit(3);
    const items: { title: string; entries: ExamEntry[] }[] = [];
    for (const h of heads ?? []) {
      const all = await loadEntries(sb, (h as any).id);
      items.push({ title: (h as any).title, entries: classIds ? all.filter((e) => classIds!.includes(e.classId)) : all });
    }
    return { ok: true, items };
  });
