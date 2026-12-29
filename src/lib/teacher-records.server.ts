/**
 * Teacher write paths: daily attendance, subject scores (+ submit to the
 * principal) and house points. These were UI-only before, so nothing a teacher
 * entered reached parents, report cards or the house leaderboard.
 *
 * All use the service role AFTER checking the caller is a teacher of this
 * school and that the pupil / class / subject is within their scope.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireAuth } from "./auth-guard.server";
import { waecGrade } from "./dashboard-utils";
import { notifyUsers } from "./messaging.server";
import { holidayDates, parseYmd, schoolDays, ymd } from "./school-days";

function svc() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  return createClient(m ? `https://${m[1]}.supabase.co` : url, key, { auth: { persistSession: false } });
}

type Ctx = { userId: string; schoolId: string; role: string; isStaffAdmin: boolean };
type CtxResult = { ok: true; ctx: Ctx } | { ok: false; error: string };

/** Signed-in staff member (teacher, or owner/principal who also teaches). */
async function teacherCtx(): Promise<CtxResult> {
  const auth = await requireAuth();
  if (!auth.ok) return { ok: false, error: auth.error };
  const { userId, schoolId, role } = auth.user;
  if (!schoolId) return { ok: false, error: "Your account isn't linked to a school." };
  if (role === "teacher") return { ok: true, ctx: { userId, schoolId, role, isStaffAdmin: false } };
  if (role === "owner" || role === "principal") {
    const { data } = await svc()
      .from("user_roles")
      .select("id")
      .eq("user_id", userId)
      .eq("school_id", schoolId)
      .eq("role", "teacher")
      .limit(1);
    if ((data?.length ?? 0) > 0) return { ok: true, ctx: { userId, schoolId, role: "teacher", isStaffAdmin: true } };
  }
  return { ok: false, error: "Only teachers can do this." };
}

/** The class this teacher is class teacher of (null if none). */
async function myClassId(ctx: Ctx): Promise<string | null> {
  const { data } = await svc()
    .from("classes")
    .select("id")
    .eq("school_id", ctx.schoolId)
    .eq("teacher_id", ctx.userId)
    .limit(1);
  return data?.[0]?.id ?? null;
}

async function currentTermId(schoolId: string): Promise<string | null> {
  const { data } = await svc().from("terms").select("id").eq("school_id", schoolId).eq("is_current", true).limit(1);
  return data?.[0]?.id ?? null;
}

/* ------------------------------ Attendance ------------------------------ */

const STATES = ["present", "absent", "late", "excused"] as const;

export const getAttendanceServer = createServerFn({ method: "GET" })
  .validator((d: { date: string }) => d)
  .handler(async ({ data }): Promise<{ ok: true; marks: Record<string, string> } | { ok: false; error: string }> => {
    const g = await teacherCtx();
    if (!g.ok) return g;
    const classId = await myClassId(g.ctx);
    if (!classId) return { ok: true, marks: {} };
    const { data: rows, error } = await svc()
      .from("attendance")
      .select("pupil_id, state")
      .eq("school_id", g.ctx.schoolId)
      .eq("class_id", classId)
      .eq("on_date", data.date);
    if (error) return { ok: false, error: error.message };
    return { ok: true, marks: Object.fromEntries((rows ?? []).map((r: any) => [r.pupil_id, r.state])) };
  });

async function saveDay(ctx: Ctx, data: { date: string; marks: Record<string, string> }): Promise<{ ok: true; saved: number } | { ok: false; error: string }> {
    const g = { ctx };
    {
      const d = new Date(data.date + "T00:00:00");
      if (d.getDay() === 0 || d.getDay() === 6) return { ok: false, error: "Weekends are not school days." };
      const { data: hol } = await svc()
        .from("calendar_events")
        .select("starts_at,ends_at,type")
        .eq("school_id", ctx.schoolId)
        .eq("type", "Holiday");
      if (holidayDates(hol ?? []).has(data.date)) return { ok: false, error: "That day is marked as a public holiday." };
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.date)) return { ok: false, error: "Invalid date." };
    if (data.date > new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 10)) {
      return { ok: false, error: "You can't take the register for a future date." };
    }
    const classId = await myClassId(g.ctx);
    if (!classId) return { ok: false, error: "Only the class teacher can take the register." };

    const ids = Object.keys(data.marks);
    if (ids.length === 0) return { ok: false, error: "Mark at least one pupil first." };
    const { data: pupils } = await svc()
      .from("pupils")
      .select("id")
      .eq("school_id", g.ctx.schoolId)
      .eq("class_id", classId)
      .in("id", ids);
    const allowed = new Set((pupils ?? []).map((p: any) => p.id));
    const rows = ids
      .filter((id) => allowed.has(id) && (STATES as readonly string[]).includes(data.marks[id]!))
      .map((id) => ({
        school_id: g.ctx.schoolId,
        pupil_id: id,
        class_id: classId,
        taken_by: g.ctx.userId,
        on_date: data.date,
        state: data.marks[id]!,
      }));
    if (rows.length === 0) return { ok: false, error: "None of those pupils are in your class." };
    const sb = svc();
    const { data: prevRows } = await sb
      .from("attendance")
      .select("pupil_id, state")
      .eq("on_date", data.date)
      .in("pupil_id", rows.map((r) => r.pupil_id));
    const prev = new Map((prevRows ?? []).map((r: any) => [r.pupil_id, r.state as string]));

    const { error } = await sb.from("attendance").upsert(rows, { onConflict: "pupil_id,on_date" });
    if (error) return { ok: false, error: error.message };

    // Free in-app notices: parent + the principal(s) of this campus. Never blocks the save.
    try {
      const changed = rows.filter((r) => (prev.get(r.pupil_id) === "absent") !== (r.state === "absent"));
      if (changed.length > 0) {
        const { data: cls } = await sb.from("classes").select("campus_id").eq("id", classId).maybeSingle();
        const { data: pr } = await sb.from("user_roles").select("user_id, campus_id").eq("school_id", g.ctx.schoolId).eq("role", "principal");
        const principalIds = (pr ?? [])
          .filter((x: any) => !x.campus_id || x.campus_id === cls?.campus_id)
          .map((x: any) => x.user_id as string);
        const { data: info } = await sb
          .from("pupils")
          .select("id, first_name, last_name, parent_id")
          .in("id", changed.map((c) => c.pupil_id));
        const nice = new Date(data.date).toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "long" });
        for (const c of changed) {
          const p = (info ?? []).find((x: any) => x.id === c.pupil_id);
          if (!p) continue;
          const name = [p.first_name, p.last_name].filter(Boolean).join(" ");
          const absent = c.state === "absent";
          const key = `absence:${c.pupil_id}:${data.date}`;
          if (p.parent_id) {
            await notifyUsers({
              schoolId: g.ctx.schoolId,
              userIds: [p.parent_id],
              category: "absence",
              title: absent ? `${name} was marked absent` : `${name}'s attendance was corrected`,
              body: absent ? `${nice}. If this is a mistake, please contact the school.` : `${nice}: now marked ${c.state}.`,
              link: "/parent/school",
              pupilId: c.pupil_id,
              dedupeKey: key,
            });
            // Email the parent too (free, via Resend). Only for a new absence.
            if (absent) {
              const { data: u } = await sb.auth.admin.getUserById(p.parent_id);
              const to = u?.user?.email;
              if (to) {
                const { sendSimpleEmail } = await import("./simple-email.server");
                const text = `${name} was marked absent from school on ${nice}. If this is a mistake, please contact the school. Open SchoolPay Lite to see the attendance record.`;
                await sendSimpleEmail({ to, subject: `${name} was marked absent today`, text, html: `<p>${text}</p>` });
              }
              // Paid SMS: only if the owner turned it on and this parent agreed.
              const { maybeSmsParent } = await import("./sms.server");
              await maybeSmsParent({
                schoolId: g.ctx.schoolId,
                parentUserId: p.parent_id,
                category: "absence",
                text: `${name} was marked absent from school today, ${nice}. Please contact the school if this is a mistake.`,
                pupilId: c.pupil_id,
                onceKey: key,
              });
            }
          }
          await notifyUsers({
            schoolId: g.ctx.schoolId,
            userIds: principalIds,
            category: "absence",
            title: absent ? `${name} marked absent` : `${name}'s absence was corrected`,
            body: `${nice}${absent ? "" : `: now ${c.state}`}`,
            link: "/principal",
            pupilId: c.pupil_id,
            dedupeKey: key,
          });
        }
      }
    } catch (e) {
      console.error("[attendance] notify failed", e);
    }
    return { ok: true, saved: rows.length };
}

export const saveAttendanceServer = createServerFn({ method: "POST" })
  .validator((d: { date: string; marks: Record<string, string> }) => d)
  .handler(async ({ data }): Promise<{ ok: true; saved: number } | { ok: false; error: string }> => {
    const g = await teacherCtx();
    if (!g.ok) return g;
    return saveDay(g.ctx, data);
  });

/* ------------------------ Weekly register (grid) ------------------------ */

function mondayOf(dateStr: string): string {
  const d = parseYmd(dateStr);
  const dow = d.getDay();
  d.setDate(d.getDate() - (dow === 0 ? 6 : dow - 1));
  return ymd(d);
}

export type RegisterWeek = {
  term: { name: string; session: string; startsOn: string | null; endsOn: string | null } | null;
  weekNo: number | null;
  weekStart: string;
  days: { date: string; holiday: string | null }[];
  pupils: { id: string; name: string; admissionNo: string }[];
  marks: Record<string, Record<string, string>>;
  totals: Record<string, { present: number; total: number }>;
};

export const getRegisterServer = createServerFn({ method: "POST" })
  .validator((d: { weekStart?: string }) => d)
  .handler(async ({ data }): Promise<{ ok: true; week: RegisterWeek } | { ok: false; error: string }> => {
    const g = await teacherCtx();
    if (!g.ok) return g;
    const classId = await myClassId(g.ctx);
    if (!classId) return { ok: false, error: "Only the class teacher has a register." };
    const sb = svc();
    const weekStart = mondayOf(data.weekStart ?? ymd(new Date()));
    const dates = Array.from({ length: 5 }, (_, i) => {
      const d = parseYmd(weekStart);
      d.setDate(d.getDate() + i);
      return ymd(d);
    });
    const [{ data: termRow }, { data: pupils }, { data: events }] = await Promise.all([
      sb.from("terms").select("name,session,starts_on,ends_on").eq("school_id", g.ctx.schoolId).eq("is_current", true).limit(1),
      sb.from("pupils").select("id,first_name,last_name,admission_no").eq("class_id", classId).order("first_name"),
      sb.from("calendar_events").select("title,starts_at,ends_at,type").eq("school_id", g.ctx.schoolId).eq("type", "Holiday"),
    ]);
    const term = termRow?.[0] ?? null;
    const ids = (pupils ?? []).map((p: any) => p.id);
    const startS = term?.starts_on ?? dates[0]!;
    const { data: att } = ids.length
      ? await sb.from("attendance").select("pupil_id,on_date,state").in("pupil_id", ids).gte("on_date", startS < dates[0]! ? startS : dates[0]!)
      : { data: [] as any[] };
    const hols = holidayDates(events ?? []);
    const holTitle = (date: string) => {
      for (const e of events ?? []) if (holidayDates([e as any]).has(date)) return (e as any).title as string;
      return null;
    };
    const marks: Record<string, Record<string, string>> = {};
    const present: Record<string, number> = {};
    const today = ymd(new Date());
    const termEnd = term?.ends_on && term.ends_on < today ? term.ends_on : today;
    for (const a of att ?? []) {
      if (dates.includes(a.on_date)) (marks[a.pupil_id] ??= {})[a.on_date] = a.state;
      if (term?.starts_on && a.on_date >= term.starts_on && a.on_date <= termEnd && (a.state === "present" || a.state === "late")) {
        present[a.pupil_id] = (present[a.pupil_id] ?? 0) + 1;
      }
    }
    const total = term?.starts_on && termEnd >= term.starts_on ? schoolDays(term.starts_on, termEnd, hols).length : 0;
    const totals: Record<string, { present: number; total: number }> = {};
    for (const id of ids) totals[id] = { present: present[id] ?? 0, total };
    const weekNo = term?.starts_on
      ? Math.floor((parseYmd(weekStart).getTime() - parseYmd(mondayOf(term.starts_on)).getTime()) / (7 * 86400000)) + 1
      : null;
    return {
      ok: true,
      week: {
        term: term ? { name: term.name, session: term.session, startsOn: term.starts_on, endsOn: term.ends_on } : null,
        weekNo: weekNo && weekNo > 0 ? weekNo : null,
        weekStart,
        days: dates.map((date) => ({ date, holiday: hols.has(date) ? (holTitle(date) ?? "Holiday") : null })),
        pupils: (pupils ?? []).map((p: any) => ({
          id: p.id,
          name: [p.first_name, p.last_name].filter(Boolean).join(" ") || "—",
          admissionNo: p.admission_no ?? "—",
        })),
        marks,
        totals,
      },
    };
  });

export const saveRegisterServer = createServerFn({ method: "POST" })
  .validator((d: { days: { date: string; marks: Record<string, string> }[] }) => d)
  .handler(async ({ data }): Promise<{ ok: true; saved: number } | { ok: false; error: string }> => {
    const g = await teacherCtx();
    if (!g.ok) return g;
    let saved = 0;
    for (const day of data.days) {
      if (Object.keys(day.marks).length === 0) continue;
      const r = await saveDay(g.ctx, day);
      if (!r.ok) return r;
      saved += r.saved;
    }
    return { ok: true, saved };
  });

/** Class teachers can flag a day as a public holiday (or undo their own flag). */
export const setHolidayServer = createServerFn({ method: "POST" })
  .validator((d: { date: string; holiday: boolean; title?: string }) => d)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const g = await teacherCtx();
    if (!g.ok) return g;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.date)) return { ok: false, error: "Invalid date." };
    const sb = svc();
    const dayStart = `${data.date}T00:00:00+01:00`;
    const dayEnd = `${data.date}T23:59:59+01:00`;
    if (data.holiday) {
      const { error } = await sb.from("calendar_events").insert({
        school_id: g.ctx.schoolId,
        title: (data.title || "Public holiday").slice(0, 80),
        type: "Holiday",
        starts_at: dayStart,
        ends_at: dayEnd,
        created_by: g.ctx.userId,
      });
      return error ? { ok: false, error: error.message } : { ok: true };
    }
    const { error } = await sb
      .from("calendar_events")
      .delete()
      .eq("school_id", g.ctx.schoolId)
      .eq("type", "Holiday")
      .eq("created_by", g.ctx.userId)
      .gte("starts_at", dayStart)
      .lte("starts_at", dayEnd);
    return error ? { ok: false, error: error.message } : { ok: true };
  });

/* -------------------------------- Scores -------------------------------- */

async function canScoreSubject(ctx: Ctx, subjectId: string): Promise<boolean> {
  const { data } = await svc()
    .from("teacher_subjects")
    .select("id")
    .eq("teacher_id", ctx.userId)
    .eq("subject_id", subjectId)
    .eq("school_id", ctx.schoolId)
    .limit(1);
  return (data?.length ?? 0) > 0;
}

export const getScoresServer = createServerFn({ method: "GET" })
  .validator((d: { classId: string; subjectId: string }) => d)
  .handler(
    async ({ data }): Promise<
      { ok: true; termId: string | null; scores: Record<string, { ca: string; exam: string }> } | { ok: false; error: string }
    > => {
      const g = await teacherCtx();
      if (!g.ok) return g;
      const termId = await currentTermId(g.ctx.schoolId);
      const { data: pupils } = await svc()
        .from("pupils")
        .select("id")
        .eq("school_id", g.ctx.schoolId)
        .eq("class_id", data.classId);
      const ids = (pupils ?? []).map((p: any) => p.id);
      if (ids.length === 0 || !termId) return { ok: true, termId, scores: {} };
      const { data: rows, error } = await svc()
        .from("scores")
        .select("pupil_id, ca_score, exam_score")
        .eq("school_id", g.ctx.schoolId)
        .eq("subject_id", data.subjectId)
        .eq("term_id", termId)
        .in("pupil_id", ids);
      if (error) return { ok: false, error: error.message };
      return {
        ok: true,
        termId,
        scores: Object.fromEntries(
          (rows ?? []).map((r: any) => [
            r.pupil_id,
            { ca: r.ca_score == null ? "" : String(r.ca_score), exam: r.exam_score == null ? "" : String(r.exam_score) },
          ]),
        ),
      };
    },
  );

export const saveScoresServer = createServerFn({ method: "POST" })
  .validator(
    (d: { classId: string; subjectId: string; rows: { pupilId: string; ca: string; exam: string }[]; submit: boolean }) => d,
  )
  .handler(async ({ data }): Promise<{ ok: true; saved: number; submitted: boolean } | { ok: false; error: string }> => {
    const g = await teacherCtx();
    if (!g.ok) return g;
    if (!(await canScoreSubject(g.ctx, data.subjectId))) {
      return { ok: false, error: "You are not assigned to this subject. Ask your principal." };
    }
    const termId = await currentTermId(g.ctx.schoolId);
    if (!termId) return { ok: false, error: "The principal has not set the current term yet. Ask them to set it on their Overview page (Current term), then try again." };

    const sb = svc();
    const [{ data: settings }, { data: pupils }] = await Promise.all([
      sb.from("report_card_settings").select("ca_weight, exam_weight").eq("school_id", g.ctx.schoolId).maybeSingle(),
      sb.from("pupils").select("id").eq("school_id", g.ctx.schoolId).eq("class_id", data.classId),
    ]);
    const maxCa = settings?.ca_weight ?? 40;
    const maxExam = settings?.exam_weight ?? 60;
    const inClass = new Set((pupils ?? []).map((p: any) => p.id));

    const filled = data.rows.filter((r) => inClass.has(r.pupilId) && (r.ca !== "" || r.exam !== ""));
    let saved = 0;
    for (const r of filled) {
      const ca = Math.max(0, Math.min(maxCa, Number(r.ca) || 0));
      const exam = Math.max(0, Math.min(maxExam, Number(r.exam) || 0));
      const grade = waecGrade(ca + exam);
      const { data: existing } = await sb
        .from("scores")
        .select("id")
        .eq("school_id", g.ctx.schoolId)
        .eq("pupil_id", r.pupilId)
        .eq("subject_id", data.subjectId)
        .eq("term_id", termId)
        .limit(1);
      const payload = { ca_score: ca, exam_score: exam, grade: grade.grade, remark: grade.remark, entered_by: g.ctx.userId };
      const res = existing?.[0]
        ? await sb.from("scores").update(payload).eq("id", existing[0].id)
        : await sb.from("scores").insert({
            ...payload,
            school_id: g.ctx.schoolId,
            pupil_id: r.pupilId,
            subject_id: data.subjectId,
            term_id: termId,
          });
      if (res.error) return { ok: false, error: res.error.message };
      saved++;
    }

    if (data.submit) {
      if (saved === 0) return { ok: false, error: "Enter at least one score before submitting." };
      // Make sure each scored pupil has a (draft) report card for the principal to review.
      for (const r of filled) {
        const { data: rc } = await sb
          .from("report_cards")
          .select("id")
          .eq("school_id", g.ctx.schoolId)
          .eq("pupil_id", r.pupilId)
          .eq("term_id", termId)
          .limit(1);
        if (!rc?.[0]) {
          await sb.from("report_cards").insert({
            school_id: g.ctx.schoolId,
            pupil_id: r.pupilId,
            term_id: termId,
            published: false,
          });
        }
      }
    }
    return { ok: true, saved, submitted: data.submit };
  });

/* ------------------------------ House points ----------------------------- */

export const awardHousePointsServer = createServerFn({ method: "POST" })
  .validator((d: { pupilId: string; points: number; reason: string }) => d)
  .handler(async ({ data }): Promise<{ ok: true; houseName: string } | { ok: false; error: string }> => {
    const g = await teacherCtx();
    if (!g.ok) return g;
    const pts = Math.trunc(Number(data.points));
    if (!Number.isFinite(pts) || pts <= 0 || pts > 100) return { ok: false, error: "Points must be between 1 and 100." };

    const sb = svc();
    const { data: pupil } = await sb
      .from("pupils")
      .select("id, house_id")
      .eq("id", data.pupilId)
      .eq("school_id", g.ctx.schoolId)
      .maybeSingle();
    if (!pupil?.house_id) return { ok: false, error: "That pupil has no house yet." };
    const { data: house } = await sb
      .from("houses")
      .select("id, name, points")
      .eq("id", pupil.house_id)
      .eq("school_id", g.ctx.schoolId)
      .maybeSingle();
    if (!house) return { ok: false, error: "House not found." };

    const { error: e1 } = await sb.from("house_points").insert({
      school_id: g.ctx.schoolId,
      house_id: house.id,
      pupil_id: pupil.id,
      points: pts,
      reason: (data.reason || "Good conduct").slice(0, 200),
      awarded_by: g.ctx.userId,
    });
    if (e1) return { ok: false, error: e1.message };
    const { error: e2 } = await sb
      .from("houses")
      .update({ points: (house.points ?? 0) + pts })
      .eq("id", house.id);
    if (e2) return { ok: false, error: e2.message };
    return { ok: true, houseName: house.name };
  });
