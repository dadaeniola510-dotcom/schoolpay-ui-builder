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

export const saveAttendanceServer = createServerFn({ method: "POST" })
  .validator((d: { date: string; marks: Record<string, string> }) => d)
  .handler(async ({ data }): Promise<{ ok: true; saved: number } | { ok: false; error: string }> => {
    const g = await teacherCtx();
    if (!g.ok) return g;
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
