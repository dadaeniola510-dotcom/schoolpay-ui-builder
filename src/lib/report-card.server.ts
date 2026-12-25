/**
 * Real report-card data for parents, students and school staff.
 * Parents can't read `scores` directly (RLS), so this server function does the
 * access check and builds everything: subjects, totals, average, class position
 * and attendance for the term.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireAuth } from "./auth-guard.server";
import { holidayDates, schoolDays, ymd } from "./school-days";

function svc() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  return createClient(m ? `https://${m[1]}.supabase.co` : url, key, { auth: { persistSession: false } });
}

export type ReportCardData = {
  id: string;
  schoolName: string;
  pupilName: string;
  admissionNo: string;
  className: string;
  term: string;
  session: string;
  published: boolean;
  publishedOn: string;
  caMax: number;
  examMax: number;
  rows: { subject: string; ca: number; exam: number; total: number; grade: string; remark: string }[];
  average: number;
  position: number | null;
  classSize: number;
  attendance: { present: number; total: number };
  remark: string;
};

export async function attendanceSummary(
  sb: ReturnType<typeof svc>,
  schoolId: string,
  pupilId: string,
  term: { starts_on: string | null; ends_on: string | null } | null,
): Promise<{ present: number; total: number }> {
  const { data: rows } = await sb.from("attendance").select("on_date,state").eq("pupil_id", pupilId);
  const all = rows ?? [];
  const startS = term?.starts_on ?? null;
  const endS = term?.ends_on ?? null;
  const inTerm = all.filter((r: any) => (!startS || r.on_date >= startS) && (!endS || r.on_date <= endS));
  const present = inTerm.filter((r: any) => r.state === "present" || r.state === "late").length;
  if (!startS) return { present, total: inTerm.length };
  const { data: ev } = await sb
    .from("calendar_events")
    .select("starts_at,ends_at,type")
    .eq("school_id", schoolId)
    .eq("type", "Holiday");
  const today = ymd(new Date());
  const upTo = endS && endS < today ? endS : today;
  if (upTo < startS) return { present, total: 0 };
  const total = schoolDays(startS, upTo, holidayDates(ev ?? [])).length;
  return { present: Math.min(present, total || present), total: Math.max(total, present) };
}

export const getReportCardsServer = createServerFn({ method: "POST" })
  .validator((d: { pupilId: string }) => d)
  .handler(async ({ data }): Promise<{ ok: true; cards: ReportCardData[] } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svc();
    const { data: pupil } = await sb
      .from("pupils")
      .select("id,school_id,class_id,first_name,last_name,admission_no,parent_id,student_user_id,campus_id")
      .eq("id", data.pupilId)
      .maybeSingle();
    if (!pupil) return { ok: false, error: "Pupil not found." };

    const uid = auth.user.userId;
    const isFamily = pupil.parent_id === uid || pupil.student_user_id === uid;
    let isStaff = false;
    if (!isFamily) {
      const { data: r } = await sb
        .from("user_roles")
        .select("role,campus_id")
        .eq("user_id", uid)
        .eq("school_id", pupil.school_id)
        .in("role", ["owner", "principal"]);
      isStaff = (r ?? []).some((x: any) => x.role === "owner" || !x.campus_id || x.campus_id === pupil.campus_id);
    }
    if (!isFamily && !isStaff) return { ok: false, error: "Not allowed." };

    let q = sb.from("report_cards").select("id,term_id,published,head_remark,created_at").eq("pupil_id", pupil.id).order("created_at", { ascending: false });
    if (!isStaff) q = q.eq("published", true);
    const { data: cards } = await q;
    if (!cards || cards.length === 0) return { ok: true, cards: [] };

    const [{ data: school }, { data: cls }, { data: settings }] = await Promise.all([
      sb.from("schools").select("name").eq("id", pupil.school_id).maybeSingle(),
      pupil.class_id ? sb.from("classes").select("name").eq("id", pupil.class_id).maybeSingle() : Promise.resolve({ data: null }),
      sb.from("report_card_settings").select("ca_weight,exam_weight").eq("school_id", pupil.school_id).maybeSingle(),
    ]);
    const caMax = settings?.ca_weight ?? 40;
    const examMax = settings?.exam_weight ?? 60;

    const out: ReportCardData[] = [];
    for (const c of cards) {
      const { data: term } = c.term_id
        ? await sb.from("terms").select("name,session,starts_on,ends_on").eq("id", c.term_id).maybeSingle()
        : { data: null };
      const { data: scoreRows } = await sb
        .from("scores")
        .select("pupil_id,subject_id,ca_score,exam_score,grade,remark")
        .eq("school_id", pupil.school_id)
        .eq("term_id", c.term_id);
      const { data: subjects } = await sb.from("subjects").select("id,name").eq("school_id", pupil.school_id);
      const subjName = new Map((subjects ?? []).map((s: any) => [s.id, s.name as string]));

      const mine = (scoreRows ?? []).filter((s: any) => s.pupil_id === pupil.id);
      const rows = mine
        .map((s: any) => ({
          subject: subjName.get(s.subject_id) ?? "Subject",
          ca: Number(s.ca_score ?? 0),
          exam: Number(s.exam_score ?? 0),
          total: Number(s.ca_score ?? 0) + Number(s.exam_score ?? 0),
          grade: s.grade ?? "—",
          remark: s.remark ?? "",
        }))
        .sort((a, b) => a.subject.localeCompare(b.subject));
      const average = rows.length ? Math.round((rows.reduce((t, r) => t + r.total, 0) / rows.length) * 10) / 10 : 0;

      // Position among classmates who have scores this term.
      let position: number | null = null;
      let classSize = 0;
      if (pupil.class_id) {
        const { data: mates } = await sb.from("pupils").select("id").eq("class_id", pupil.class_id);
        const mateIds = new Set((mates ?? []).map((m: any) => m.id));
        const totals = new Map<string, { sum: number; n: number }>();
        for (const s of scoreRows ?? []) {
          if (!mateIds.has((s as any).pupil_id)) continue;
          const t = totals.get((s as any).pupil_id) ?? { sum: 0, n: 0 };
          t.sum += Number((s as any).ca_score ?? 0) + Number((s as any).exam_score ?? 0);
          t.n += 1;
          totals.set((s as any).pupil_id, t);
        }
        const avgs = [...totals.entries()].map(([id, t]) => ({ id, avg: t.sum / t.n }));
        classSize = avgs.length;
        if (totals.has(pupil.id)) {
          const mineAvg = totals.get(pupil.id)!.sum / totals.get(pupil.id)!.n;
          position = 1 + avgs.filter((a) => a.avg > mineAvg + 1e-9).length;
        }
      }

      out.push({
        id: c.id,
        schoolName: school?.name ?? "School",
        pupilName: [pupil.first_name, pupil.last_name].filter(Boolean).join(" "),
        admissionNo: pupil.admission_no ?? "—",
        className: cls?.name ?? "—",
        term: term?.name ?? "Term",
        session: term?.session ?? "",
        published: !!c.published,
        publishedOn: c.created_at,
        caMax,
        examMax,
        rows,
        average,
        position,
        classSize,
        attendance: await attendanceSummary(sb, pupil.school_id, pupil.id, term),
        remark: c.head_remark ?? "",
      });
    }
    return { ok: true, cards: out };
  });
