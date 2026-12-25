/** Optional fee items: compulsory items bill every term, optional ones only when the parent picks them. */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireAuth } from "./auth-guard.server";

function svc() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  return createClient(m ? `https://${m[1]}.supabase.co` : url, key, { auth: { persistSession: false } });
}

type Sb = ReturnType<typeof svc>;

async function currentTermId(sb: Sb, schoolId: string): Promise<string | null> {
  const { data } = await sb.from("terms").select("id").eq("school_id", schoolId).eq("is_current", true).limit(1);
  return data?.[0]?.id ?? null;
}

/** Items that apply to this pupil's class this term (current term, or untied items). */
async function classItems(sb: Sb, schoolId: string, classId: string | null) {
  if (!classId) return [];
  const termId = await currentTermId(sb, schoolId);
  const { data } = await sb
    .from("fee_structures")
    .select("id,term_id,amount_kobo,optional")
    .eq("school_id", schoolId)
    .eq("class_id", classId);
  return (data ?? []).filter((f: any) => !termId || !f.term_id || f.term_id === termId) as {
    id: string;
    amount_kobo: number;
    optional: boolean | null;
  }[];
}

/** Compulsory items + the optional ones this pupil's parent chose. */
export async function feeTotalKobo(sb: Sb, schoolId: string, pupilId: string, classId: string | null): Promise<number> {
  const items = await classItems(sb, schoolId, classId);
  const { data: sel } = await sb.from("fee_selections").select("fee_structure_id").eq("pupil_id", pupilId);
  const chosen = new Set((sel ?? []).map((s: any) => s.fee_structure_id));
  return items.reduce((t, f) => t + (f.optional ? (chosen.has(f.id) ? f.amount_kobo : 0) : f.amount_kobo), 0);
}

export const selectOptionalFeesServer = createServerFn({ method: "POST" })
  .validator((d: { pupilId: string; itemIds: string[] }) => d)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svc();
    const { data: pupil } = await sb
      .from("pupils")
      .select("id,school_id,class_id,parent_id")
      .eq("id", data.pupilId)
      .maybeSingle();
    if (!pupil || pupil.parent_id !== auth.user.userId) return { ok: false, error: "Not allowed." };

    const items = await classItems(sb, pupil.school_id, pupil.class_id);
    const optionalIds = new Set(items.filter((i) => i.optional).map((i) => i.id));
    const wanted = [...new Set(data.itemIds)].filter((id) => optionalIds.has(id));

    const compulsory = items.filter((i) => !i.optional).reduce((t, i) => t + i.amount_kobo, 0);
    const newTotal = compulsory + items.filter((i) => wanted.includes(i.id)).reduce((t, i) => t + i.amount_kobo, 0);

    const { data: inv } = await sb
      .from("invoices")
      .select("id,paid_kobo,total_kobo")
      .eq("pupil_id", pupil.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (inv && (inv.paid_kobo ?? 0) > newTotal) {
      return { ok: false, error: "You have already paid for this item, so it can't be removed." };
    }

    await sb.from("fee_selections").delete().eq("pupil_id", pupil.id).in("fee_structure_id", [...optionalIds]);
    if (wanted.length > 0) {
      const { error } = await sb
        .from("fee_selections")
        .insert(wanted.map((id) => ({ school_id: pupil.school_id, pupil_id: pupil.id, fee_structure_id: id })));
      if (error) return { ok: false, error: error.message };
    }
    if (inv) {
      const paid = inv.paid_kobo ?? 0;
      await sb
        .from("invoices")
        .update({ total_kobo: newTotal, status: paid >= newTotal && newTotal > 0 ? "paid" : paid > 0 ? "part_paid" : "unpaid" })
        .eq("id", inv.id);
    }
    return { ok: true };
  });
