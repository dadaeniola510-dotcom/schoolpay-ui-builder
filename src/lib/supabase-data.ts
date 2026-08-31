/**
 * Supabase-backed data access layer for SchoolPay Lite.
 *
 * Replaces the in-memory mock store as the source of truth. Every hook here
 * reads from (or writes to) the live Supabase project. When there is no data,
 * components render a proper empty state — never seeded demo content.
 *
 * All reads use the browser Supabase client (anon key, subject to RLS).
 * Writes that need to bypass RLS go through the server functions in
 * `paystack.server.ts` / `supabase.server.ts` (service role).
 */

import { useCallback, useEffect, useState } from "react";

import { getSupabase } from "./supabase";
import type { Role } from "./app-state";

/* ------------------------------------------------------------------ */
/* Generic async hook                                                  */
/* ------------------------------------------------------------------ */

export type AsyncState<T> = {
  data: T | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
};

/** Runs `fn` whenever `deps` change; exposes data/loading/error + reload. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): AsyncState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fn()
      .then((result) => {
        if (!cancelled) {
          setData(result);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err?.message ?? "Something went wrong");
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => run(), [run]);

  return { data, loading, error, reload: () => run() };
}

/* ------------------------------------------------------------------ */
/* Types (mirrors of the live schema)                                  */
/* ------------------------------------------------------------------ */

export type SchoolRow = {
  id: string;
  name: string;
  slug: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  logo_url: string | null;
  custom_domain: string | null;
  status: string | null;
  plan: string | null;
  pupil_cap: number | null;
  paystack_subaccount_code: string | null;
  settlement_bank: string | null;
  account_number: string | null;
};

export type StaffMember = {
  userId: string;
  role: string;
  schoolId: string | null;
  fullName: string | null;
  email: string | null;
  phone: string | null;
};

export type PupilRow = {
  id: string;
  school_id: string;
  class_id: string | null;
  house_id: string | null;
  admission_no: string | null;
  first_name: string | null;
  last_name: string | null;
  gender: string | null;
  parent_id: string | null;
  student_user_id: string | null;
  active: boolean | null;
};

export type HouseRow = {
  id: string;
  school_id: string;
  name: string;
  colour: string | null;
  points: number;
};

export type PaymentRow = {
  id: string;
  school_id: string;
  pupil_id: string | null;
  paid_by: string | null;
  amount_kobo: number;
  channel: string | null;
  reference: string | null;
  status: string;
  paid_at: string | null;
  created_at: string;
};

export type SubscriptionRow = {
  id: string;
  school_id: string;
  plan: string;
  status: string;
  renews_on: string | null;
  amount_kobo: number;
};

export type TrainingVideoRow = {
  id: string;
  title: string;
  description: string | null;
  url: string;
  audience: string | null;
  category: string | null;
  sort_order: number;
  published: boolean;
  created_at: string;
};

export type ReportCardRow = {
  id: string;
  school_id: string;
  pupil_id: string;
  term_id: string | null;
  published: boolean;
  pdf_url: string | null;
  head_remark: string | null;
  created_at: string;
};

export type ReportCardSettingsRow = {
  id: string;
  school_id: string;
  ca_weight: number;
  exam_weight: number;
  show_position: boolean;
  signature_url: string | null;
};

export type AuditRow = {
  id: string;
  actor: string | null;
  school_id: string | null;
  action: string | null;
  entity: string | null;
  entity_id: string | null;
  created_at: string;
};

/* ------------------------------------------------------------------ */
/* Fetchers                                                            */
/* ------------------------------------------------------------------ */

export function useSchools(): AsyncState<SchoolRow[]> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb) return [];
    const { data, error } = await sb
      .from("schools")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as SchoolRow[];
  }, []);
}

export function useSchool(schoolId: string | null | undefined): AsyncState<SchoolRow | null> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !schoolId) return null;
    const { data, error } = await sb
      .from("schools")
      .select("*")
      .eq("id", schoolId)
      .maybeSingle();
    if (error) throw error;
    return (data as SchoolRow) ?? null;
  }, [schoolId]);
}

/** Staff for a school — joins user_roles + profiles. */
export function useSchoolStaff(
  schoolId: string | null | undefined,
  role?: Role | Role[],
): AsyncState<StaffMember[]> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !schoolId) return [];
    let query = sb
      .from("user_roles")
      .select("user_id, role, school_id, profiles!inner(full_name, email, phone)")
      .eq("school_id", schoolId);
    const roles = role ? (Array.isArray(role) ? role : [role]) : null;
    if (roles && roles.length) {
      const mapped = roles.map((r) => (r === "finance_staff" ? "finance" : r));
      query = query.in("role", mapped);
    }
    const { data, error } = await query.order("role");
    if (error) throw error;
    return (data ?? []).map((row: any) => {
      const p = row.profiles ?? {};
      return {
        userId: row.user_id,
        role: row.role,
        schoolId: row.school_id,
        fullName: p.full_name ?? null,
        email: p.email ?? null,
        phone: p.phone ?? null,
      } as StaffMember;
    });
  }, [schoolId, JSON.stringify(role)]);
}

export function useSchoolPupils(schoolId: string | null | undefined): AsyncState<PupilRow[]> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !schoolId) return [];
    const { data, error } = await sb
      .from("pupils")
      .select("*")
      .eq("school_id", schoolId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as PupilRow[];
  }, [schoolId]);
}

export function useSchoolHouses(schoolId: string | null | undefined): AsyncState<HouseRow[]> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !schoolId) return [];
    const { data, error } = await sb
      .from("houses")
      .select("*")
      .eq("school_id", schoolId)
      .order("points", { ascending: false });
    if (error) throw error;
    return (data ?? []) as HouseRow[];
  }, [schoolId]);
}

export function useSchoolPayments(schoolId: string | null | undefined): AsyncState<PaymentRow[]> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !schoolId) return [];
    const { data, error } = await sb
      .from("payments")
      .select("*")
      .eq("school_id", schoolId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as PaymentRow[];
  }, [schoolId]);
}

export function useSchoolSubscription(
  schoolId: string | null | undefined,
): AsyncState<SubscriptionRow | null> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !schoolId) return null;
    const { data, error } = await sb
      .from("subscriptions")
      .select("*")
      .eq("school_id", schoolId)
      .order("amount_kobo", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return (data as SubscriptionRow) ?? null;
  }, [schoolId]);
}

export function useTrainingVideos(audience?: string): AsyncState<TrainingVideoRow[]> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb) return [];
    let query = sb
      .from("training_videos")
      .select("*")
      .eq("published", true)
      .order("sort_order", { ascending: true });
    if (audience) query = query.eq("audience", audience);
    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []) as TrainingVideoRow[];
  }, [audience]);
}

export function useReportCardSettings(
  schoolId: string | null | undefined,
): AsyncState<ReportCardSettingsRow | null> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !schoolId) return null;
    const { data, error } = await sb
      .from("report_card_settings")
      .select("*")
      .eq("school_id", schoolId)
      .maybeSingle();
    if (error) throw error;
    return (data as ReportCardSettingsRow) ?? null;
  }, [schoolId]);
}

export function useAuditLog(limit = 50): AsyncState<AuditRow[]> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb) return [];
    const { data, error } = await sb
      .from("audit_log")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw error;
    return (data ?? []) as AuditRow[];
  }, [limit]);
}

/* ------------------------------------------------------------------ */
/* Invite codes                                                        */
/* ------------------------------------------------------------------ */

/**
 * Invite codes are self-contained: the role is encoded in the prefix so
 * /accept-invite can resolve it without a persistent invitations table.
 * The school id travels as a `school` query param on the shareable link.
 */
const ROLE_PREFIX: Record<string, string> = {
  teacher: "TCH",
  finance_staff: "FIN",
  principal: "PRN",
};

export function generateInviteCode(role: "teacher" | "finance_staff" | "principal"): string {
  const prefix = ROLE_PREFIX[role] ?? "TCH";
  const seg = () =>
    Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, "X");
  return `${prefix}-${seg()}-${seg()}`;
}

/** Derives a role from an invite code's prefix. */
export function roleFromInviteCode(code: string): Role | null {
  const upper = code.trim().toUpperCase();
  if (upper.startsWith("TCH")) return "teacher";
  if (upper.startsWith("FIN")) return "finance_staff";
  if (upper.startsWith("PRN")) return "principal";
  return null;
}

export function inviteLinkFor(code: string, schoolId: string): string {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}/accept-invite?code=${encodeURIComponent(code)}&school=${encodeURIComponent(schoolId)}`;
}

/* ------------------------------------------------------------------ */
/* Mutation helpers                                                    */
/* ------------------------------------------------------------------ */

/** Creates a house for a school (RLS permitting). */
export async function createHouse(
  schoolId: string,
  name: string,
  colour: string,
): Promise<HouseRow | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data, error } = await sb
    .from("houses")
    .insert({ school_id: schoolId, name, colour, points: 0 })
    .select()
    .single();
  if (error) throw error;
  return data as HouseRow;
}

/** Links a parent to a pupil by admission number. Returns the pupil or null. */
export async function linkPupilToParent(
  admissionNo: string,
  parentId: string,
): Promise<{ ok: true; pupil: PupilRow } | { ok: false; error: string }> {
  const sb = getSupabase();
  if (!sb) return { ok: false, error: "Database is not configured." };
  const { data: pupil, error } = await sb
    .from("pupils")
    .select("*")
    .eq("admission_no", admissionNo.trim())
    .maybeSingle();
  if (error) return { ok: false, error: error.message };
  if (!pupil) return { ok: false, error: "No pupil matches that Student ID." };
  const { error: updateError } = await sb
    .from("pupils")
    .update({ parent_id: parentId })
    .eq("id", (pupil as PupilRow).id);
  if (updateError) return { ok: false, error: updateError.message };
  return { ok: true, pupil: pupil as PupilRow };
}
