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
import { canonicalUrl } from "./url";
import type { Role } from "./app-state";
import { getPendingApprovalsServer } from "./approvals-data.server";
import type { ApprovalSchool } from "./approvals-data.server";
export type { ApprovalSchool };
import { getTeacherSubjectsServer } from "./teacher-assignments.server";
import { getSubscriptionState } from "./subscription-lifecycle.server";
import type { SchoolHomepageSettingsRow } from "./school-homepage";
export type { SchoolHomepageSettingsRow } from "./school-homepage";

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

  useEffect(run, [run]);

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
  campusId: string | null;
  fullName: string | null;
  email: string | null;
  phone: string | null;
};

export type PupilRow = {
  id: string;
  school_id: string;
  class_id: string | null;
  house_id: string | null;
  campus_id: string | null;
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
  payment_type: string | null;
};

/** Parent-submitted manual payment awaiting finance approval. */
export type PaymentDeclarationRow = {
  id: string;
  school_id: string;
  pupil_id: string;
  declared_by: string;
  amount_kobo: number;
  payment_date: string;
  method: string;
  reference: string | null;
  note: string | null;
  proof_url: string | null;
  status: "pending" | "approved" | "rejected" | "needs_clarification";
  review_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  approved_payment_id: string | null;
  created_at: string;
};

/** Reusable fee credit (overpayment / reversal). */
export type FeeCreditRow = {
  id: string;
  school_id: string;
  pupil_id: string;
  source_payment_id: string | null;
  source_declaration_id: string | null;
  original_amount_kobo: number;
  used_amount_kobo: number;
  remaining_amount_kobo: number;
  created_at: string;
};

export type FeeCreditAllocationRow = {
  id: string;
  fee_credit_id: string;
  school_id: string;
  pupil_id: string;
  invoice_id: string | null;
  amount_kobo: number;
  allocated_at: string;
};

/** Finance ledger record of a reversed payment (original payment preserved). */
export type PaymentReversalRow = {
  id: string;
  payment_id: string;
  school_id: string;
  pupil_id: string | null;
  reason: string;
  reversed_by: string | null;
  reversed_at: string;
  applied_reversed_kobo: number;
  credit_reversed_kobo: number;
  flagged: boolean;
  review_note: string | null;
};

export type SubscriptionRow = {
  id: string;
  school_id: string;
  plan: string;
  status: string;
  renews_on: string | null;
  amount_kobo: number;
  /** When the one-time licence was paid (null = not bought yet). */
  licence_paid_at?: string | null;
  /** End of the included / paid support year. */
  current_period_end?: string | null;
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

/** Pending school approvals with CAC/MOE data from owner user_metadata. */
export function usePendingApprovals(): AsyncState<ApprovalSchool[]> {
  return useAsync(async () => {
    const result = await getPendingApprovalsServer();
    if (!result.ok) throw new Error(result.error);
    return result.schools;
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

/** Per-school homepage settings (public read via RLS policy). */
export function useSchoolHomepageSettings(
  schoolId: string | null | undefined,
): AsyncState<SchoolHomepageSettingsRow | null> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !schoolId) return null;
    const { data, error } = await sb
      .from("school_homepage_settings")
      .select("*")
      .eq("school_id", schoolId)
      .maybeSingle();
    if (error) throw error;
    return (data as SchoolHomepageSettingsRow) ?? null;
  }, [schoolId]);
}

/** Staff for a school — fetches user_roles + profiles (no FK join, two queries). */
export function useSchoolStaff(
  schoolId: string | null | undefined,
  role?: Role | Role[],
): AsyncState<StaffMember[]> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !schoolId) return [];

    // 1. Fetch user_roles for this school
    let query = sb
      .from("user_roles")
      .select("user_id, role, school_id, campus_id")
      .eq("school_id", schoolId);
    const roles = role ? (Array.isArray(role) ? role : [role]) : null;
    if (roles && roles.length) {
      const mapped = roles.map((r) => (r === "finance_staff" ? "finance" : r));
      query = query.in("role", mapped);
    }
    const { data: roleRows, error } = await query.order("role");
    if (error) throw error;
    if (!roleRows || roleRows.length === 0) return [];

    // 2. Fetch profiles for these user IDs (no FK between the tables)
    const userIds = roleRows.map((r) => r.user_id);
    const { data: profileRows, error: profileError } = await sb
      .from("profiles")
      .select("id, full_name, email, phone")
      .in("id", userIds);
    if (profileError) throw profileError;

    // 3. Merge role rows with their profile
    const profileMap = new Map((profileRows ?? []).map((p: any) => [p.id, p]));
    return roleRows.map((row: any) => {
      const p = profileMap.get(row.user_id) ?? {};
      return {
        userId: row.user_id,
        role: row.role,
        schoolId: row.school_id,
        campusId: row.campus_id ?? null,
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

/** Finance: payment declarations for the school, optionally filtered by status. */
export function useSchoolDeclarations(
  schoolId: string | null | undefined,
  status?: string,
): AsyncState<PaymentDeclarationRow[]> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !schoolId) return [];
    let q = sb
      .from("payment_declarations")
      .select("*")
      .eq("school_id", schoolId)
      .order("created_at", { ascending: false });
    if (status && status !== "all") q = q.eq("status", status);
    const { data, error } = await q;
    if (error) throw error;
    return (data ?? []) as PaymentDeclarationRow[];
  }, [schoolId, status]);
}

/** Parent: declarations for one pupil (the parent's own child — RLS-scoped). */
export function usePupilDeclarations(pupilId: string | null | undefined): AsyncState<PaymentDeclarationRow[]> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !pupilId) return [];
    const { data, error } = await sb
      .from("payment_declarations")
      .select("*")
      .eq("pupil_id", pupilId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as PaymentDeclarationRow[];
  }, [pupilId]);
}

/** Parent/finance: fee credits for a pupil, with their allocation history. */
export function usePupilFeeCredits(pupilId: string | null | undefined): AsyncState<{
  credits: FeeCreditRow[];
  allocations: FeeCreditAllocationRow[];
}> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !pupilId) return { credits: [], allocations: [] };
    const [credRes, allocRes] = await Promise.all([
      sb.from("fee_credits").select("*").eq("pupil_id", pupilId).order("created_at", { ascending: false }),
      sb
        .from("fee_credit_allocations")
        .select("*")
        .eq("pupil_id", pupilId)
        .order("allocated_at", { ascending: false }),
    ]);
    if (credRes.error) throw credRes.error;
    if (allocRes.error) throw allocRes.error;
    return {
      credits: (credRes.data ?? []) as FeeCreditRow[],
      allocations: (allocRes.data ?? []) as FeeCreditAllocationRow[],
    };
  }, [pupilId]);
}

/** Finance: every fee credit in the school that still has value left to spend. */
export function useSchoolFeeCredits(schoolId: string | null | undefined): AsyncState<FeeCreditRow[]> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !schoolId) return [];
    const { data, error } = await sb
      .from("fee_credits")
      .select("*")
      .eq("school_id", schoolId)
      .gt("remaining_amount_kobo", 0)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as FeeCreditRow[];
  }, [schoolId]);
}

/** Super Admin: every flagged payment reversal across all schools (RLS-scoped). */
export function useFlaggedReversals(): AsyncState<PaymentReversalRow[]> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb) return [];
    const { data, error } = await sb
      .from("payment_reversals")
      .select("*")
      .eq("flagged", true)
      .order("reversed_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as PaymentReversalRow[];
  }, []);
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

export type SubscriptionStateData = {
  status: string;
  plan: string | null;
  daysRemaining: number;
  trialEndsAt: string | null;
  graceEndsAt: string | null;
  renewsOn: string | null;
  canUseApp: boolean;
  /** false when the annual management fee is overdue (AI/SMS/WhatsApp paused). */
  premiumEnabled: boolean;
  message: string | null;
};

export function useSubscriptionState(
  schoolId: string | null | undefined,
): AsyncState<SubscriptionStateData | null> {
  return useAsync(async () => {
    if (!schoolId) return null;
    const result = await getSubscriptionState({ data: { schoolId } });
    if (!result.ok) throw new Error("Subscription state unavailable.");
    return {
      status: result.status,
      plan: result.plan,
      daysRemaining: result.daysRemaining,
      trialEndsAt: result.trialEndsAt,
      graceEndsAt: result.graceEndsAt,
      renewsOn: result.renewsOn,
      canUseApp: result.canUseApp,
      premiumEnabled: result.premiumEnabled,
      message: result.message,
    };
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
/* Additional types (extended schema)                                  */
/* ------------------------------------------------------------------ */

export type ClassRow = {
  id: string;
  school_id: string;
  name: string;
  level: string | null;
  teacher_id: string | null;
  campus_id: string | null;
};

export type FeeStructureRow = {
  id: string;
  school_id: string;
  class_id: string | null;
  term_id: string | null;
  name: string | null;
  amount_kobo: number;
  compulsory: boolean | null;
  optional?: boolean | null;
};

export type FeeOverrideRow = {
  id: string;
  school_id: string;
  pupil_id: string | null;
  fee_structure_id: string | null;
  amount_kobo: number;
  reason: string | null;
};

export type CalendarEventRow = {
  id: string;
  school_id: string;
  title: string;
  type: string | null;
  description: string | null;
  starts_at: string;
  ends_at: string | null;
  created_by: string | null;
};

export type HomeworkRow = {
  id: string;
  school_id: string;
  class_id: string | null;
  subject_id: string | null;
  title: string;
  body: string | null;
  due_on: string | null;
  created_by: string | null;
  created_at: string;
  published: boolean;
  source_type?: string | null;
  source_ref?: string | null;
  questions?: string | null;
  given_in_class?: boolean | null;
  attachment_urls?: string[] | null;
};

export type NoteRow = {
  id: string;
  school_id: string;
  class_id: string | null;
  subject_id: string | null;
  title: string;
  body: string | null;
  file_url: string | null;
  created_by: string | null;
  created_at: string;
};

export type PastQuestionRow = {
  id: string;
  school_id: string;
  subject: string | null;
  level: string | null;
  year: number | null;
  title: string;
  file_url: string | null;
  created_at: string;
};

export type AttendanceRow = {
  id: string;
  school_id: string;
  pupil_id: string | null;
  class_id: string | null;
  taken_by: string | null;
  on_date: string | null;
  state: string | null;
  note: string | null;
};

export type SuperAdminRow = {
  user_id: string;
  email: string;
  created_at: string;
};

export type TermRow = {
  id: string;
  school_id: string;
  name: string;
  session: string | null;
  starts_on: string | null;
  ends_on: string | null;
  is_current: boolean | null;
};

export type InvoiceRow = {
  id: string;
  school_id: string;
  pupil_id: string | null;
  term_id: string | null;
  reference: string | null;
  total_kobo: number;
  paid_kobo: number;
  status: string | null;
  due_on: string | null;
  created_at: string;
};

export type AnnouncementRow = {
  id: string;
  school_id: string;
  title: string;
  body: string | null;
  audience: string | null;
  created_by: string | null;
  created_at: string;
};

export type ScoreRow = {
  id: string;
  pupil_id: string;
  subject_id: string | null;
  ca_score: number | null;
  exam_score: number | null;
  created_at: string;
};

export type SubjectRow = {
  id: string;
  school_id: string;
  name: string;
  code: string | null;
};

/* ------------------------------------------------------------------ */
/* Extended fetchers                                                   */
/* ------------------------------------------------------------------ */

export function useClasses(schoolId: string | null | undefined): AsyncState<ClassRow[]> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !schoolId) return [];
    const { data, error } = await sb
      .from("classes")
      .select("*")
      .eq("school_id", schoolId)
      .is("archived_at", null)
      .order("name", { ascending: true });
    if (error) throw error;
    return (data ?? []) as ClassRow[];
  }, [schoolId]);
}

export function useSubjects(schoolId: string | null | undefined): AsyncState<SubjectRow[]> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !schoolId) return [];
    const { data, error } = await sb
      .from("subjects")
      .select("*")
      .eq("school_id", schoolId)
      .order("name", { ascending: true });
    if (error) throw error;
    return (data ?? []) as SubjectRow[];
  }, [schoolId]);
}

export function useFeeStructures(schoolId: string | null | undefined): AsyncState<FeeStructureRow[]> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !schoolId) return [];
    const { data, error } = await sb
      .from("fee_structures")
      .select("*")
      .eq("school_id", schoolId)
      .order("name", { ascending: true });
    if (error) throw error;
    return (data ?? []) as FeeStructureRow[];
  }, [schoolId]);
}

export function useFeeOverrides(schoolId: string | null | undefined): AsyncState<FeeOverrideRow[]> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !schoolId) return [];
    // NOTE: fee_overrides has no created_at column — do not order by it
    // (PostgREST returns a 400: column does not exist).
    const { data, error } = await sb
      .from("fee_overrides")
      .select("*")
      .eq("school_id", schoolId);
    if (error) throw error;
    return (data ?? []) as FeeOverrideRow[];
  }, [schoolId]);
}

export function useCalendarEvents(schoolId: string | null | undefined): AsyncState<CalendarEventRow[]> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !schoolId) return [];
    const { data, error } = await sb
      .from("calendar_events")
      .select("*")
      .eq("school_id", schoolId)
      .order("starts_at", { ascending: true });
    if (error) throw error;
    return (data ?? []) as CalendarEventRow[];
  }, [schoolId]);
}

export function useHomework(
  schoolId: string | null | undefined,
  publishedOnly = false,
): AsyncState<HomeworkRow[]> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !schoolId) return [];
    let query = sb
      .from("homework")
      .select("*")
      .eq("school_id", schoolId);
    if (publishedOnly) query = query.eq("published", true);
    const { data, error } = await query.order("due_on", { ascending: false });
    if (error) throw error;
    return (data ?? []) as HomeworkRow[];
  }, [schoolId, publishedOnly]);
}

export function useNotes(schoolId: string | null | undefined): AsyncState<NoteRow[]> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !schoolId) return [];
    const { data, error } = await sb
      .from("notes")
      .select("*")
      .eq("school_id", schoolId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as NoteRow[];
  }, [schoolId]);
}

export function usePastQuestions(schoolId: string | null | undefined): AsyncState<PastQuestionRow[]> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !schoolId) return [];
    const { data, error } = await sb
      .from("past_questions")
      .select("*")
      .eq("school_id", schoolId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as PastQuestionRow[];
  }, [schoolId]);
}

export function useAttendance(schoolId: string | null | undefined): AsyncState<AttendanceRow[]> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !schoolId) return [];
    const { data, error } = await sb
      .from("attendance")
      .select("*")
      .eq("school_id", schoolId)
      .order("on_date", { ascending: false })
      .limit(200);
    if (error) throw error;
    return (data ?? []) as AttendanceRow[];
  }, [schoolId]);
}

export function useSuperAdmins(): AsyncState<SuperAdminRow[]> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb) return [];
    const { data, error } = await sb
      .from("super_admins")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as SuperAdminRow[];
  }, []);
}

export function useTerms(schoolId: string | null | undefined): AsyncState<TermRow[]> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !schoolId) return [];
    const { data, error } = await sb
      .from("terms")
      .select("*")
      .eq("school_id", schoolId)
      .order("starts_on", { ascending: false });
    if (error) throw error;
    return (data ?? []) as TermRow[];
  }, [schoolId]);
}

export function useInvoices(schoolId: string | null | undefined): AsyncState<InvoiceRow[]> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !schoolId) return [];
    const { data, error } = await sb
      .from("invoices")
      .select("*")
      .eq("school_id", schoolId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as InvoiceRow[];
  }, [schoolId]);
}

export function useAnnouncements(schoolId: string | null | undefined): AsyncState<AnnouncementRow[]> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !schoolId) return [];
    const { data, error } = await sb
      .from("announcements")
      .select("*")
      .eq("school_id", schoolId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as AnnouncementRow[];
  }, [schoolId]);
}

export function useReportCards(schoolId: string | null | undefined): AsyncState<ReportCardRow[]> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !schoolId) return [];
    const { data, error } = await sb
      .from("report_cards")
      .select("*")
      .eq("school_id", schoolId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as ReportCardRow[];
  }, [schoolId]);
}

/** Platform-wide notes (for admin library). */
export function useAllNotes(): AsyncState<NoteRow[]> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb) return [];
    const { data, error } = await sb
      .from("notes")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw error;
    return (data ?? []) as NoteRow[];
  }, []);
}

export type SharedLibraryFileRow = {
  id: string;
  kind: "note" | "past_question";
  title: string;
  subject: string | null;
  year: number | null;
  file_name: string;
  file_url: string;
  file_size: number | null;
  created_at: string;
};

/** Platform-wide shared library uploads curated by the Super Admin. */
export function useSharedLibraryFiles(): AsyncState<SharedLibraryFileRow[]> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb) return [];
    const { data, error } = await sb
      .from("shared_library_files")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as SharedLibraryFileRow[];
  }, []);
}

/** Platform-wide past questions (for admin library). */
export function useAllPastQuestions(): AsyncState<PastQuestionRow[]> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb) return [];
    const { data, error } = await sb
      .from("past_questions")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw error;
    return (data ?? []) as PastQuestionRow[];
  }, []);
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
  // Built from the trusted APP_URL, never the request Host / window origin,
  // so an invite link always points at the canonical SchoolPay origin.
  // Use "invite" (not "code") to avoid clashing with Supabase's PKCE auth
  // "code" param that gets appended to the redirect URL by inviteUserByEmail.
  return canonicalUrl(`/accept-invite?invite=${encodeURIComponent(code)}&school=${encodeURIComponent(schoolId)}`);
}

/**
 * Fetches the school for the currently logged-in user.
 * Uses the auth session's school_id from user_roles/profiles.
 * Returns null if the user has no school or is not logged in.
 */
export function useMySchool(): AsyncState<SchoolRow | null> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb) return null;
    const { data: userData } = await sb.auth.getUser();
    const userId = userData.user?.id;
    if (!userId) return null;
    // Get school_id from user_roles — fetch all rows and prefer one
    // with a non-null school_id (trigger may create a null row first).
    const { data: roleRows, error } = await sb
      .from("user_roles")
      .select("school_id")
      .eq("user_id", userId);
    if (error) return null;
    const roleRow = (roleRows ?? []).find((r) => r.school_id);
    if (!roleRow?.school_id) return null;
    // Fetch the school
    const { data: school, error: schoolError } = await sb
      .from("schools")
      .select("*")
      .eq("id", roleRow.school_id)
      .maybeSingle();
    if (schoolError) throw schoolError;
    return (school as SchoolRow) ?? null;
  }, []);
}

/** Fetches the pupil record for the currently logged-in student. */
export function useStudentPupil(
  userId: string | null | undefined,
): AsyncState<PupilRow | null> {
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !userId) return null;
    const { data, error } = await sb
      .from("pupils")
      .select("*")
      .eq("student_user_id", userId)
      .maybeSingle();
    if (error) throw error;
    return (data as PupilRow) ?? null;
  }, [userId]);
}

/** Fetches the subject IDs assigned to a teacher (from auth app_metadata). */
export function useMyAssignedSubjects(
  userId: string | null | undefined,
): AsyncState<string[]> {
  return useAsync(async () => {
    if (!userId) return [];
    const result = await getTeacherSubjectsServer({ data: { userId } });
    if (!result.ok) return [];
    return result.subjectIds;
  }, [userId]);
}

/** Derives teacher role flags (class teacher, house system, subjects) from live data. */
export function useTeacherFlags(
  schoolId: string | null | undefined,
  userId: string | null | undefined,
): {
  isClassTeacher: boolean;
  houseSystemEnabled: boolean;
  assignedClassId: string | null;
  assignedSubjectIds: string[];
  hasSubjects: boolean;
} {
  const { data: classes } = useClasses(schoolId);
  const { data: houses } = useSchoolHouses(schoolId);
  const { data: subjectIds } = useMyAssignedSubjects(userId);

  const assignedClass = (classes ?? []).find((c) => c.teacher_id === userId) ?? null;
  const isClassTeacher = !!assignedClass;
  const houseSystemEnabled = (houses ?? []).length > 0;
  const assignedSubjectIds = subjectIds ?? [];
  const hasSubjects = assignedSubjectIds.length > 0;

  return {
    isClassTeacher,
    houseSystemEnabled,
    assignedClassId: assignedClass?.id ?? null,
    assignedSubjectIds,
    hasSubjects,
  };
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

/* ------------------------------------------------------------------ */
/* Campuses (multi-campus management)                                 */
/* ------------------------------------------------------------------ */

export type CampusRow = {
  id: string;
  school_id: string;
  name: string;
  address: string | null;
  campus_code: string;
  is_main_campus: boolean;
  archived_at: string | null;
  created_at: string;
};

/** Fetches non-archived campuses for a school (browser client, subject to RLS). */
export function useCampuses(schoolId: string | null) {
  return useAsync(async () => {
    if (!schoolId) return [];
    const sb = getSupabase();
    if (!sb) return [];
    const { data, error } = await sb
      .from("campuses")
      .select("*")
      .eq("school_id", schoolId)
      .is("archived_at", null)
      .order("is_main_campus", { ascending: false })
      .order("created_at", { ascending: true });
    if (error) throw error;
    return (data ?? []) as CampusRow[];
  }, [schoolId]);
}

/** Principal status per campus (server-side — staff_invitations is not client-readable). */
export type CampusPrincipalInfo = {
  campusId: string;
  campusName: string;
  principalName: string | null;
  principalEmail: string | null;
  principalPhone: string | null;
  inviteCode: string | null;
  status: "active" | "pending" | "expired" | "none";
};

export function useCampusPrincipals(schoolId: string | null) {
  return useAsync(async () => {
    if (!schoolId) return [];
    const { getCampusPrincipalsServer } = await import("./staff-invitation.server");
    const result = await getCampusPrincipalsServer({ data: { schoolId } });
    if (!result.ok) throw new Error(result.error);
    return result.campuses as CampusPrincipalInfo[];
  }, [schoolId]);
}

