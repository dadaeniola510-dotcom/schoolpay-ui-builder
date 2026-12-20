/**
 * Sections for combined (nursery + primary + secondary) schools.
 * A section is a campus with `section` = 'primary' | 'secondary', so the
 * campus-level data isolation already in the database applies to it.
 * The Primary section is led by a Head Teacher: a principal role row scoped
 * to that campus. Only the owner appoints, removes or replaces a Head Teacher.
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

async function ownerCtx() {
  const auth = await requireAuth();
  if (!auth.ok) return { ok: false as const, error: auth.error };
  if (auth.user.role !== "owner" || !auth.user.schoolId) {
    return { ok: false as const, error: "Only the school owner can do this." };
  }
  return { ok: true as const, sb: svcClient(), schoolId: auth.user.schoolId };
}

export type SectionInfo = {
  campusId: string;
  name: string;
  section: "primary" | "secondary";
  head: { userId: string; name: string; email: string } | null;
};

export const getSectionsServer = createServerFn({ method: "GET" }).handler(
  async (): Promise<Result<{ combined: boolean; sections: SectionInfo[] }>> => {
    const c = await ownerCtx();
    if (!c.ok) return c;
    const { sb, schoolId } = c;
    const { data: school } = await sb.from("schools").select("school_type").eq("id", schoolId).maybeSingle();
    const combined = (school as any)?.school_type === "combined";
    const { data: camps } = await sb.from("campuses").select("id,name,section").eq("school_id", schoolId).not("section", "is", null).is("archived_at", null);
    const ids = (camps ?? []).map((x: any) => x.id);
    const { data: roles } = ids.length
      ? await sb.from("user_roles").select("user_id,campus_id").eq("school_id", schoolId).eq("role", "principal").in("campus_id", ids)
      : { data: [] as any[] };
    const userIds = (roles ?? []).map((r: any) => r.user_id);
    const { data: profs } = userIds.length ? await sb.from("profiles").select("id,full_name,email").in("id", userIds) : { data: [] as any[] };
    const sections: SectionInfo[] = (camps ?? []).map((cp: any) => {
      const r = (roles ?? []).find((x: any) => x.campus_id === cp.id);
      const p = r ? (profs ?? []).find((x: any) => x.id === r.user_id) : null;
      return {
        campusId: cp.id,
        name: cp.name,
        section: cp.section,
        head: r ? { userId: r.user_id, name: p?.full_name ?? "Unnamed", email: p?.email ?? "" } : null,
      };
    });
    return { ok: true, combined, sections };
  },
);

type Sb = ReturnType<typeof svcClient>;

async function createSections(sb: Sb, schoolId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: school } = await sb.from("schools").select("school_type").eq("id", schoolId).maybeSingle();
  if ((school as any)?.school_type !== "combined") {
    return { ok: false, error: "Sections are for schools that teach both primary and secondary." };
  }
  const { data: existing } = await sb.from("campuses").select("id,name,is_main_campus,section").eq("school_id", schoolId).is("archived_at", null);
  if ((existing ?? []).some((x: any) => x.section)) return { ok: true };
  if ((existing?.length ?? 0) > 1) {
    return { ok: false, error: "This school already has several campuses. Archive the extra campuses first." };
  }

  let secondaryId: string;
  if (existing?.length === 1) {
    secondaryId = existing[0].id;
    await sb.from("campuses").update({ section: "secondary", name: "Secondary Section" }).eq("id", secondaryId);
  } else {
    const { data: s, error } = await sb
      .from("campuses")
      .insert({ school_id: schoolId, name: "Secondary Section", campus_code: "SEC", is_main_campus: true, section: "secondary" })
      .select("id")
      .single();
    if (error || !s) return { ok: false, error: "Could not create the Secondary section." };
    secondaryId = s.id;
  }
  const { data: p, error: pErr } = await sb
    .from("campuses")
    .insert({ school_id: schoolId, name: "Primary Section", campus_code: "PRI", is_main_campus: false, section: "primary" })
    .select("id")
    .single();
  if (pErr || !p) return { ok: false, error: "Could not create the Primary section." };

  // Move creche / nursery / primary classes (and their pupils) to Primary; the rest to Secondary.
  const primaryLevels = ["creche", "nursery", "primary"];
  const { data: classes } = await sb.from("classes").select("id,level").eq("school_id", schoolId);
  const primaryIds = (classes ?? []).filter((x: any) => primaryLevels.includes(x.level)).map((x: any) => x.id);
  const otherIds = (classes ?? []).filter((x: any) => !primaryLevels.includes(x.level)).map((x: any) => x.id);
  if (primaryIds.length) {
    await sb.from("classes").update({ campus_id: p.id }).in("id", primaryIds);
    await sb.from("pupils").update({ campus_id: p.id }).in("class_id", primaryIds);
    await sb.from("exams").update({ campus_id: p.id }).in("class_id", primaryIds);
  }
  if (otherIds.length) {
    await sb.from("classes").update({ campus_id: secondaryId }).in("id", otherIds);
    await sb.from("pupils").update({ campus_id: secondaryId }).in("class_id", otherIds);
    await sb.from("exams").update({ campus_id: secondaryId }).in("class_id", otherIds);
  }
  return { ok: true };
}

/** Folds the two sections back into one site. The Head Teacher loses access. */
async function mergeSections(sb: Sb, schoolId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: camps } = await sb.from("campuses").select("id,section").eq("school_id", schoolId).not("section", "is", null).is("archived_at", null);
  const primary = (camps ?? []).find((c: any) => c.section === "primary");
  const secondary = (camps ?? []).find((c: any) => c.section === "secondary");
  if (!secondary) return { ok: true };
  if (primary) {
    await sb.from("user_roles").delete().eq("school_id", schoolId).eq("campus_id", primary.id).eq("role", "principal");
    for (const table of ["classes", "pupils", "exams", "user_roles", "staff_invitations"]) {
      await sb.from(table).update({ campus_id: secondary.id }).eq("campus_id", primary.id);
    }
    await sb.from("campuses").delete().eq("id", primary.id);
  }
  await sb.from("campuses").update({ section: null, name: "Main Campus" }).eq("id", secondary.id);
  return { ok: true };
}

export type SiteLayout = "single" | "sections" | "campuses";

export const getSiteLayoutServer = createServerFn({ method: "GET" }).handler(
  async (): Promise<Result<{ layout: SiteLayout; combined: boolean }>> => {
    const c = await ownerCtx();
    if (!c.ok) return c;
    const { data: school } = await c.sb.from("schools").select("school_type,multi_campus_enabled").eq("id", c.schoolId).maybeSingle();
    const { data: camps } = await c.sb.from("campuses").select("section").eq("school_id", c.schoolId).is("archived_at", null);
    const layout: SiteLayout = (camps ?? []).some((x: any) => x.section)
      ? "sections"
      : (school as any)?.multi_campus_enabled
        ? "campuses"
        : "single";
    return { ok: true, layout, combined: (school as any)?.school_type === "combined" };
  },
);

/** The owner decides how the school is organised. */
export const setSiteLayoutServer = createServerFn({ method: "POST" })
  .validator((input: { layout: SiteLayout }) => input)
  .handler(async ({ data }): Promise<Result<{}>> => {
    const c = await ownerCtx();
    if (!c.ok) return c;
    const { sb, schoolId } = c;
    const { data: camps } = await sb.from("campuses").select("id,section").eq("school_id", schoolId).is("archived_at", null);
    const hasSections = (camps ?? []).some((x: any) => x.section);

    if (data.layout === "sections") {
      const r = await createSections(sb, schoolId);
      if (!r.ok) return r;
      await sb.from("schools").update({ multi_campus_enabled: true }).eq("id", schoolId);
      return { ok: true };
    }
    if (hasSections) {
      const r = await mergeSections(sb, schoolId);
      if (!r.ok) return r;
    }
    if (data.layout === "single") {
      const { count } = await sb.from("campuses").select("id", { count: "exact", head: true }).eq("school_id", schoolId).is("archived_at", null);
      if ((count ?? 0) > 1) return { ok: false, error: "You have several campuses. Archive the extra ones first, then choose One site." };
      await sb.from("schools").update({ multi_campus_enabled: false }).eq("id", schoolId);
    } else {
      await sb.from("schools").update({ multi_campus_enabled: true }).eq("id", schoolId);
    }
    return { ok: true };
  });

/** Kept for older callers: same as choosing "sections". */
export const setupSectionsServer = createServerFn({ method: "POST" }).handler(async (): Promise<Result<{}>> => {
  const c = await ownerCtx();
  if (!c.ok) return c;
  const r = await createSections(c.sb, c.schoolId);
  if (!r.ok) return r;
  await c.sb.from("schools").update({ multi_campus_enabled: true }).eq("id", c.schoolId);
  return { ok: true };
});

/** Owner removes the Head Teacher's access (e.g. before appointing someone else). */
export const removeSectionHeadServer = createServerFn({ method: "POST" })
  .validator((input: { campusId: string }) => input)
  .handler(async ({ data }): Promise<Result<{}>> => {
    const c = await ownerCtx();
    if (!c.ok) return c;
    const { sb, schoolId } = c;
    const { data: camp } = await sb.from("campuses").select("id,section").eq("id", data.campusId).eq("school_id", schoolId).maybeSingle();
    if (!camp || !(camp as any).section) return { ok: false, error: "Section not found." };
    const { error } = await sb.from("user_roles").delete().eq("school_id", schoolId).eq("campus_id", data.campusId).eq("role", "principal");
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  });
