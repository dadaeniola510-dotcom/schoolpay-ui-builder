/**
 * Fee overrides: a fee manager asks to change one pupil's term fee; the owner (or a principal who has
 * fee access) approves or declines. Approval rewrites the pupil's invoice total.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireFeeManager } from "./auth-guard.server";

function svc() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  return createClient(m ? `https://${m[1]}.supabase.co` : url, key, { auth: { persistSession: false } });
}

export type OverrideItem = {
  id: string;
  pupilId: string;
  pupilName: string;
  className: string | null;
  previousTotalKobo: number | null;
  newTotalKobo: number;
  paidKobo: number;
  reason: string | null;
  status: "pending" | "approved" | "declined";
  decisionNote: string | null;
  createdAt: string;
  decidedAt: string | null;
};

export const listFeeOverridesServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string }) => input)
  .handler(
    async ({ data }): Promise<
      | { ok: true; items: OverrideItem[]; canDecide: boolean; pupils: { id: string; name: string; className: string | null; totalKobo: number | null }[] }
      | { ok: false; error: string }
    > => {
      const auth = await requireFeeManager(data.schoolId);
      if (!auth.ok) return auth;
      const sb = svc();
      const [ov, pu, cl, inv] = await Promise.all([
        sb.from("fee_overrides").select("*").eq("school_id", data.schoolId).order("created_at", { ascending: false }),
        sb.from("pupils").select("id, first_name, last_name, class_id").eq("school_id", data.schoolId).eq("active", true),
        sb.from("classes").select("id, name").eq("school_id", data.schoolId),
        sb.from("invoices").select("id, pupil_id, total_kobo, paid_kobo, created_at").eq("school_id", data.schoolId).order("created_at", { ascending: false }),
      ]);
      const className = new Map((cl.data ?? []).map((c) => [c.id as string, c.name as string]));
      const pupilMap = new Map(
        (pu.data ?? []).map((p) => [
          p.id as string,
          { name: [p.first_name, p.last_name].filter(Boolean).join(" ") || "Pupil", className: p.class_id ? className.get(p.class_id as string) ?? null : null },
        ]),
      );
      const latestInv = new Map<string, { total: number; paid: number }>();
      for (const i of inv.data ?? []) {
        if (!latestInv.has(i.pupil_id as string)) latestInv.set(i.pupil_id as string, { total: Number(i.total_kobo), paid: Number(i.paid_kobo) });
      }
      const items: OverrideItem[] = (ov.data ?? []).map((o) => {
        const p = pupilMap.get(o.pupil_id as string);
        return {
          id: o.id as string,
          pupilId: o.pupil_id as string,
          pupilName: p?.name ?? "Pupil",
          className: p?.className ?? null,
          previousTotalKobo: o.previous_total_kobo != null ? Number(o.previous_total_kobo) : latestInv.get(o.pupil_id as string)?.total ?? null,
          newTotalKobo: Number(o.amount_kobo),
          paidKobo: latestInv.get(o.pupil_id as string)?.paid ?? 0,
          reason: (o.reason as string) ?? null,
          status: (o.status as OverrideItem["status"]) ?? "pending",
          decisionNote: (o.decision_note as string) ?? null,
          createdAt: o.created_at as string,
          decidedAt: (o.decided_at as string) ?? null,
        };
      });
      const role = auth.user.role === "finance_staff" ? "finance" : auth.user.role;
      return {
        ok: true,
        items,
        canDecide: role === "owner" || role === "principal",
        pupils: [...pupilMap.entries()]
          .map(([id, p]) => ({ id, name: p.name, className: p.className, totalKobo: latestInv.get(id)?.total ?? null }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      };
    },
  );

export const requestFeeOverrideServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string; pupilId: string; newTotalNaira: number; reason: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireFeeManager(data.schoolId);
    if (!auth.ok) return auth;
    const reason = (data.reason ?? "").trim();
    if (reason.length < 5) return { ok: false, error: "Give a reason so the approver understands the change." };
    const naira = Number(data.newTotalNaira);
    if (!Number.isFinite(naira) || naira < 0 || naira > 100_000_000) return { ok: false, error: "Enter a valid fee amount." };
    const sb = svc();
    const { data: pupil } = await sb.from("pupils").select("id").eq("id", data.pupilId).eq("school_id", data.schoolId).maybeSingle();
    if (!pupil) return { ok: false, error: "Pupil not found." };
    const { data: invoice } = await sb
      .from("invoices")
      .select("id, total_kobo, paid_kobo")
      .eq("pupil_id", data.pupilId)
      .eq("school_id", data.schoolId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!invoice) return { ok: false, error: "This pupil has no invoice yet, so there is no fee to change." };
    const newKobo = Math.round(naira * 100);
    if (newKobo === Number(invoice.total_kobo)) return { ok: false, error: "That is the same as the current fee." };
    if (newKobo < Number(invoice.paid_kobo)) {
      return { ok: false, error: "The family has already paid more than that. Choose an amount at least equal to what is paid." };
    }
    const { data: dup } = await sb.from("fee_overrides").select("id").eq("pupil_id", data.pupilId).eq("status", "pending").limit(1);
    if (dup && dup.length > 0) return { ok: false, error: "This pupil already has a request waiting for a decision." };
    const { error } = await sb.from("fee_overrides").insert({
      school_id: data.schoolId,
      pupil_id: data.pupilId,
      invoice_id: invoice.id,
      amount_kobo: newKobo,
      previous_total_kobo: invoice.total_kobo,
      reason,
      status: "pending",
      requested_by: auth.user.userId,
    });
    if (error) return { ok: false, error: "Could not save the request. Please try again." };
    await sb.from("audit_log").insert({ actor: auth.user.userId, school_id: data.schoolId, action: "fee_override_requested", entity: "pupil", entity_id: data.pupilId, meta: { newKobo } });
    return { ok: true };
  });

export const decideFeeOverrideServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string; id: string; decision: "approve" | "decline"; note: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireFeeManager(data.schoolId);
    if (!auth.ok) return auth;
    if (auth.user.role !== "owner" && auth.user.role !== "principal") {
      return { ok: false, error: "Only the owner or principal can approve or decline fee changes." };
    }
    const note = (data.note ?? "").trim();
    if (data.decision === "decline" && note.length < 3) return { ok: false, error: "A reason is required to decline." };
    const sb = svc();
    const { data: ov } = await sb.from("fee_overrides").select("*").eq("id", data.id).eq("school_id", data.schoolId).maybeSingle();
    if (!ov) return { ok: false, error: "Request not found." };
    if (ov.status !== "pending") return { ok: false, error: "This request was already decided." };

    if (data.decision === "approve") {
      const { data: inv } = await sb.from("invoices").select("id, total_kobo, paid_kobo").eq("id", ov.invoice_id).maybeSingle();
      if (!inv) return { ok: false, error: "The invoice for this request no longer exists." };
      const total = Number(ov.amount_kobo);
      const paid = Number(inv.paid_kobo);
      if (total < paid) return { ok: false, error: "The family has since paid more than this new fee. Decline and raise a new request." };
      const status = paid >= total ? "paid" : paid > 0 ? "part_paid" : "unpaid";
      const { error: upErr } = await sb.from("invoices").update({ total_kobo: total, status }).eq("id", inv.id);
      if (upErr) return { ok: false, error: "Could not update the invoice." };
    }
    const { error } = await sb
      .from("fee_overrides")
      .update({
        status: data.decision === "approve" ? "approved" : "declined",
        decided_by: auth.user.userId,
        decided_at: new Date().toISOString(),
        decision_note: note || null,
      })
      .eq("id", data.id);
    if (error) return { ok: false, error: "Could not save the decision." };
    await sb.from("audit_log").insert({ actor: auth.user.userId, school_id: data.schoolId, action: `fee_override_${data.decision}d`, entity: "pupil", entity_id: ov.pupil_id, meta: { id: data.id, newKobo: ov.amount_kobo } });
    return { ok: true };
  });
