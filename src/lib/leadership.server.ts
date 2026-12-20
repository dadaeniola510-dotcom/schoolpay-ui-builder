/**
 * Leadership helpers:
 *  - an owner can also act as the principal (a second, school-wide role row on
 *    the SAME account, so there is one login and the dashboards combine);
 *  - the "School Manager" overview for multi-campus schools: how each campus
 *    and its principal is doing, side by side.
 *
 * A School Manager is a principal whose role row has no campus (school-wide).
 * Campus principals are scoped to their own campus by the existing RLS policies.
 * Everything here derives the school from the signed-in session, never from input.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireAuth } from "./auth-guard.server";

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

type Result<T> = ({ ok: true } & T) | { ok: false; error: string };

/* ------------------------- owner also principal ------------------------- */

export const getOwnerLeadershipServer = createServerFn({ method: "GET" }).handler(
  async (): Promise<Result<{ alsoPrincipal: boolean; multiCampus: boolean; manager: { name: string; email: string } | null }>> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    if (auth.user.role !== "owner" || !auth.user.schoolId) return { ok: false, error: "Only the school owner can view this." };
    const sb = svcClient();
    const schoolId = auth.user.schoolId;

    const [{ data: mine }, { data: school }, { data: wide }] = await Promise.all([
      sb.from("user_roles").select("id").eq("user_id", auth.user.userId).eq("school_id", schoolId).eq("role", "principal").is("campus_id", null),
      sb.from("schools").select("multi_campus_enabled,school_type").eq("id", schoolId).maybeSingle(),
      sb.from("user_roles").select("user_id").eq("school_id", schoolId).eq("role", "principal").is("campus_id", null).neq("user_id", auth.user.userId),
    ]);

    let manager: { name: string; email: string } | null = null;
    const managerId = wide?.[0]?.user_id as string | undefined;
    if (managerId) {
      const { data: p } = await sb.from("profiles").select("full_name,email").eq("id", managerId).maybeSingle();
      manager = { name: p?.full_name ?? "School Manager", email: p?.email ?? "" };
    }
    return {
      ok: true,
      alsoPrincipal: (mine?.length ?? 0) > 0,
      // In a combined school the two sections are not "campuses": wording stays Principal.
      multiCampus: school?.multi_campus_enabled === true && (school as any)?.school_type !== "combined",
      manager,
    };
  },
);

export const setOwnerAlsoPrincipalServer = createServerFn({ method: "POST" })
  .validator((input: { enabled: boolean }) => input)
  .handler(async ({ data }): Promise<Result<{ enabled: boolean }>> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    if (auth.user.role !== "owner" || !auth.user.schoolId) {
      return { ok: false, error: "Only the school owner can change this." };
    }
    const sb = svcClient();
    const schoolId = auth.user.schoolId;

    const { data: existing } = await sb
      .from("user_roles")
      .select("id")
      .eq("user_id", auth.user.userId)
      .eq("school_id", schoolId)
      .eq("role", "principal")
      .is("campus_id", null);

    if (data.enabled) {
      if ((existing?.length ?? 0) === 0) {
        const { error } = await sb
          .from("user_roles")
          .insert({ user_id: auth.user.userId, role: "principal", school_id: schoolId, campus_id: null });
        if (error) return { ok: false, error: error.message };
      }
    } else if ((existing?.length ?? 0) > 0) {
      const { error } = await sb
        .from("user_roles")
        .delete()
        .eq("user_id", auth.user.userId)
        .eq("school_id", schoolId)
        .eq("role", "principal")
        .is("campus_id", null);
      if (error) return { ok: false, error: error.message };
    }
    return { ok: true, enabled: data.enabled };
  });

/* ---------------------- principal also teaches ---------------------- */

async function principalContext() {
  const auth = await requireAuth();
  if (!auth.ok) return { ok: false as const, error: auth.error };
  const u = auth.user;
  const sb = svcClient();
  if (!u.schoolId) return { ok: false as const, error: "No school on this account." };
  let campusId = u.campusId;
  let isPrincipal = u.role === "principal";
  if (u.role === "owner") {
    const { data: pr } = await sb.from("user_roles").select("campus_id").eq("user_id", u.userId).eq("school_id", u.schoolId).eq("role", "principal");
    isPrincipal = (pr?.length ?? 0) > 0;
    campusId = pr?.[0]?.campus_id ?? null;
  }
  if (!isPrincipal) return { ok: false as const, error: "Only a principal can do this." };
  return { ok: true as const, user: u, sb, schoolId: u.schoolId, campusId };
}

export const getPrincipalTeachingServer = createServerFn({ method: "GET" }).handler(
  async (): Promise<Result<{ enabled: boolean }>> => {
    const c = await principalContext();
    if (!c.ok) return c;
    const { data } = await c.sb.from("user_roles").select("id").eq("user_id", c.user.userId).eq("school_id", c.schoolId).eq("role", "teacher");
    return { ok: true, enabled: (data?.length ?? 0) > 0 };
  },
);

export const setPrincipalAlsoTeachesServer = createServerFn({ method: "POST" })
  .validator((input: { enabled: boolean }) => input)
  .handler(async ({ data }): Promise<Result<{ enabled: boolean }>> => {
    const c = await principalContext();
    if (!c.ok) return c;
    const { sb, user, schoolId } = c;
    const { data: existing } = await sb.from("user_roles").select("id").eq("user_id", user.userId).eq("school_id", schoolId).eq("role", "teacher");
    if (data.enabled) {
      if ((existing?.length ?? 0) === 0) {
        const { error } = await sb.from("user_roles").insert({ user_id: user.userId, role: "teacher", school_id: schoolId, campus_id: c.campusId });
        if (error) return { ok: false, error: error.message };
      }
    } else if ((existing?.length ?? 0) > 0) {
      await sb.from("classes").update({ teacher_id: null }).eq("teacher_id", user.userId).eq("school_id", schoolId);
      await sb.from("user_roles").delete().eq("user_id", user.userId).eq("school_id", schoolId).eq("role", "teacher");
    }
    return { ok: true, enabled: data.enabled };
  });

/* --------------------------- campuses overview --------------------------- */

export type CampusOverviewRow = {
  campusId: string;
  name: string;
  isMain: boolean;
  principal: string | null;
  /** "primary" sections are led by a Head Teacher. */
  section: "primary" | "secondary" | null;
  pupils: number;
  newPupils30d: number;
  classes: number;
  teachers: number;
  attendanceRate: number | null;
  feeCollectedPct: number | null;
};

export type CampusesOverview = {
  rows: CampusOverviewRow[];
  totals: { pupils: number; newPupils30d: number; classes: number; teachers: number };
  feesVisible: boolean;
};

export const getCampusesOverviewServer = createServerFn({ method: "GET" }).handler(
  async (): Promise<Result<{ overview: CampusesOverview }>> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const { role, schoolId, campusId } = auth.user;
    if (!schoolId) return { ok: false, error: "No school found." };
    const schoolWide = role === "owner" || (role === "principal" && !campusId);
    if (!schoolWide) return { ok: false, error: "This overview is for the owner or school manager." };

    const sb = svcClient();
    const { data: school } = await sb.from("schools").select("principal_fee_access").eq("id", schoolId).maybeSingle();
    const feesVisible = role === "owner" || school?.principal_fee_access === true;

    const { data: campuses } = await sb
      .from("campuses")
      .select("id,name,is_main_campus,section")
      .eq("school_id", schoolId)
      .is("archived_at", null)
      .order("is_main_campus", { ascending: false });
    const list = campuses ?? [];
    if (list.length === 0) return { ok: true, overview: { rows: [], totals: { pupils: 0, newPupils30d: 0, classes: 0, teachers: 0 }, feesVisible } };

    const since = new Date(Date.now() - 30 * 86400000);
    const sinceDay = since.toISOString().slice(0, 10);

    const [{ data: classes }, { data: pupils }, { data: roles }, { data: att }, { data: term }] = await Promise.all([
      sb.from("classes").select("id,campus_id").eq("school_id", schoolId).is("archived_at", null),
      sb.from("pupils").select("id,campus_id,created_at").eq("school_id", schoolId).eq("active", true).limit(20000),
      sb.from("user_roles").select("user_id,role,campus_id").eq("school_id", schoolId).in("role", ["principal", "teacher"]),
      sb.from("attendance").select("class_id,state").eq("school_id", schoolId).gte("on_date", sinceDay).limit(50000),
      sb.from("terms").select("id").eq("school_id", schoolId).eq("is_current", true).maybeSingle(),
    ]);

    const classCampus = new Map((classes ?? []).map((c: any) => [c.id as string, c.campus_id as string | null]));
    const pupilCampus = new Map((pupils ?? []).map((p: any) => [p.id as string, p.campus_id as string | null]));

    // Principal names per campus
    const principalIds = (roles ?? []).filter((r: any) => r.role === "principal" && r.campus_id).map((r: any) => r.user_id as string);
    const { data: profs } = principalIds.length
      ? await sb.from("profiles").select("id,full_name").in("id", principalIds)
      : { data: [] as { id: string; full_name: string | null }[] };
    const nameById = new Map((profs ?? []).map((p: any) => [p.id as string, p.full_name as string | null]));

    // Fees (current term) per campus
    const feeByCampus = new Map<string, { total: number; paid: number }>();
    if (feesVisible && term?.id) {
      const { data: invs } = await sb
        .from("invoices")
        .select("pupil_id,total_kobo,paid_kobo")
        .eq("school_id", schoolId)
        .eq("term_id", term.id)
        .limit(20000);
      for (const i of invs ?? []) {
        const c = pupilCampus.get(i.pupil_id as string);
        if (!c) continue;
        const e = feeByCampus.get(c) ?? { total: 0, paid: 0 };
        e.total += Number(i.total_kobo ?? 0);
        e.paid += Number(i.paid_kobo ?? 0);
        feeByCampus.set(c, e);
      }
    }

    const rows: CampusOverviewRow[] = list.map((c: any) => {
      const cp = (pupils ?? []).filter((p: any) => p.campus_id === c.id);
      const marks = (att ?? []).filter((a: any) => classCampus.get(a.class_id as string) === c.id);
      const present = marks.filter((a: any) => a.state === "present" || a.state === "late").length;
      const fee = feeByCampus.get(c.id);
      const principalRow = (roles ?? []).find((r: any) => r.role === "principal" && r.campus_id === c.id);
      return {
        campusId: c.id,
        name: c.name,
        isMain: c.is_main_campus === true,
        section: c.section ?? null,
        principal: principalRow ? (nameById.get(principalRow.user_id as string) ?? "Principal") : null,
        pupils: cp.length,
        newPupils30d: cp.filter((p: any) => new Date(p.created_at) >= since).length,
        classes: (classes ?? []).filter((k: any) => k.campus_id === c.id).length,
        teachers: (roles ?? []).filter((r: any) => r.role === "teacher" && r.campus_id === c.id).length,
        attendanceRate: marks.length ? Math.round((present / marks.length) * 100) : null,
        feeCollectedPct: fee && fee.total > 0 ? Math.round((fee.paid / fee.total) * 100) : null,
      };
    });

    return {
      ok: true,
      overview: {
        rows,
        feesVisible,
        totals: {
          pupils: rows.reduce((a, r) => a + r.pupils, 0),
          newPupils30d: rows.reduce((a, r) => a + r.newPupils30d, 0),
          classes: rows.reduce((a, r) => a + r.classes, 0),
          teachers: rows.reduce((a, r) => a + r.teachers, 0),
        },
      },
    };
  },
);
