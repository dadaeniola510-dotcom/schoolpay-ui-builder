/**
 * Server function that fetches pending school approvals with CAC/MOE data.
 *
 * The schools table doesn't have CAC/MOE columns (we can't run DDL from the
 * sandbox), so CAC/MOE numbers and document URLs are stored in the auth user's
 * `user_metadata` at registration time. This function joins the two: it fetches
 * pending schools, then for each school fetches the owner's auth user to pull
 * CAC/MOE data out of user_metadata.
 *
 * Uses the service-role key — called from the browser but the key never leaves
 * the server.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireSuperAdmin } from "./auth-guard.server";

export type ApprovalSchool = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  status: string | null;
  plan: string | null;
  pupil_cap: number | null;
  created_by: string | null;
  created_at: string;
  // From the owner's user_metadata:
  cac_number: string | null;
  cac_document_url: string | null;
  moe_number: string | null;
  moe_document_url: string | null;
  owner_name: string | null;
  owner_email: string | null;
  // From school_applications:
  state: string | null;
  school_type: string | null;
  structure: string | null;
  existing_website_url: string | null;
  review_status: string | null;
};

export type ApprovalsResult =
  | { ok: true; schools: ApprovalSchool[] }
  | { ok: false; error: string };

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

const DOC_BUCKET = "school-documents";

/** Accepts a storage path or a legacy public URL and returns a 1-hour signed URL. */
async function signDoc(sb: ReturnType<typeof svcClient>, pathOrUrl: string | null | undefined) {
  if (!pathOrUrl) return null;
  const marker = `/${DOC_BUCKET}/`;
  const i = pathOrUrl.indexOf(marker);
  const path = pathOrUrl.startsWith("http") ? (i >= 0 ? decodeURIComponent(pathOrUrl.slice(i + marker.length)) : null) : pathOrUrl;
  if (!path) return null;
  const { data } = await sb.storage.from(DOC_BUCKET).createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

export const getPendingApprovalsServer = createServerFn({ method: "GET" })
  .handler(async (): Promise<ApprovalsResult> => {
    const auth = await requireSuperAdmin();
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();

    // 1. Fetch pending schools (all new registrations start as "pending")
    const { data: schools, error } = await sb
      .from("schools")
      .select("*")
      .eq("status", "pending")
      .order("created_at", { ascending: false });

    if (error) return { ok: false, error: error.message };
    if (!schools || schools.length === 0) return { ok: true, schools: [] };

    // 2. Collect owner user IDs (from created_by)
    const ownerIds = schools
      .map((s: any) => s.created_by)
      .filter(Boolean) as string[];

    // 3. Fetch auth user metadata for each owner
    const userMetaMap = new Map<string, any>();
    for (const uid of ownerIds) {
      const { data: userData } = await sb.auth.admin.getUserById(uid);
      if (userData?.user) {
        userMetaMap.set(uid, {
          user_metadata: userData.user.user_metadata ?? {},
          email: userData.user.email ?? null,
        });
      }
    }

    const { data: apps } = await sb
      .from("school_applications")
      .select("*")
      .in("school_id", schools.map((s: any) => s.id));
    const appMap = new Map((apps ?? []).map((a: any) => [a.school_id, a]));

    // 4. Merge school rows with the application (legacy rows fall back to owner metadata)
    const result: ApprovalSchool[] = await Promise.all(schools.map(async (s: any) => {
      const meta = userMetaMap.get(s.created_by);
      const um = meta?.user_metadata ?? {};
      const app: any = appMap.get(s.id) ?? {};
      return {
        id: s.id,
        name: s.name,
        email: s.email ?? null,
        phone: s.phone ?? null,
        address: s.address ?? null,
        status: s.status ?? null,
        plan: s.plan ?? null,
        pupil_cap: s.pupil_cap ?? null,
        created_by: s.created_by ?? null,
        created_at: s.created_at ?? "",
        cac_number: app.cac_number ?? um.cac_number ?? null,
        cac_document_url: await signDoc(sb, app.cac_document_path ?? um.cac_document_url),
        moe_number: app.moe_number ?? um.moe_number ?? null,
        moe_document_url: await signDoc(sb, app.moe_document_path ?? um.moe_document_url),
        owner_name: app.owner_name ?? um.full_name ?? null,
        owner_email: meta?.email ?? null,
        state: app.state ?? null,
        school_type: app.school_type ?? null,
        structure: app.structure ?? null,
        existing_website_url: app.existing_website_url ?? null,
        review_status: app.review_status ?? null,
      };
    }));

    return { ok: true, schools: result };
  });
