/**
 * Server function to save a fee structure for a class.
 *
 * The `fee_structures` table stores one row per line item (e.g. "Tuition",
 * "Books"), all sharing the same school_id + class_id + term_id. Saving a
 * structure for a class replaces all existing line items for that class+term
 * (delete + insert) so a principal can re-save without duplicates.
 *
 * Uses the service-role key to bypass RLS.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireFeeManager } from "./auth-guard.server";

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

export type SaveFeeStructureInput = {
  schoolId: string;
  classId: string;
  termId: string | null;
  items: { name: string; amount_kobo: number; optional?: boolean }[];
  compulsory: boolean;
};

export type SaveFeeStructureResult =
  | { ok: true }
  | { ok: false; error: string };

export const saveFeeStructureServer = createServerFn({ method: "POST" })
  .validator((input: SaveFeeStructureInput) => input)
  .handler(async ({ data }): Promise<SaveFeeStructureResult> => {
    // Authorise: only finance staff / owner, or principal if owner enabled it.
    const auth = await requireFeeManager(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };

    const sb = svcClient();

    // 1. Delete existing line items for this class + term
    let delQuery = sb
      .from("fee_structures")
      .delete()
      .eq("school_id", data.schoolId)
      .eq("class_id", data.classId);

    if (data.termId) {
      delQuery = delQuery.eq("term_id", data.termId);
    } else {
      delQuery = delQuery.is("term_id", null);
    }

    const { error: delError } = await delQuery;
    if (delError) return { ok: false, error: delError.message };

    // 2. Insert new line items
    if (data.items.length === 0) return { ok: true };

    const rows = data.items.map((item) => ({
      school_id: data.schoolId,
      class_id: data.classId,
      term_id: data.termId,
      name: item.name,
      amount_kobo: item.amount_kobo,
      compulsory: data.compulsory,
      optional: !!item.optional,
    }));

    const { error: insError } = await sb.from("fee_structures").insert(rows);
    if (insError) return { ok: false, error: insError.message };

    return { ok: true };
  });
