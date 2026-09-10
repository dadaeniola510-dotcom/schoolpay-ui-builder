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

export const getPendingApprovalsServer = createServerFn({ method: "GET" })
  .handler(async (): Promise<ApprovalsResult> => {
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

    // 4. Merge school rows with owner metadata
    const result: ApprovalSchool[] = schools.map((s: any) => {
      const meta = userMetaMap.get(s.created_by);
      const um = meta?.user_metadata ?? {};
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
        cac_number: um.cac_number ?? null,
        cac_document_url: um.cac_document_url ?? null,
        moe_number: um.moe_number ?? null,
        moe_document_url: um.moe_document_url ?? null,
        owner_name: um.full_name ?? null,
        owner_email: meta?.email ?? null,
      };
    });

    return { ok: true, schools: result };
  });
