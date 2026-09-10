/**
 * CBT exam data hooks for the student dashboard.
 * Uses Supabase client with RLS-protected queries.
 * Correct answers are NEVER fetched — student_exam_options view omits is_correct.
 */
import { useAuth } from "./auth-context";
import { useAsync } from "./supabase-data";
import { getSupabase } from "./supabase";

export type ExamSummary = {
  id: string;
  title: string;
  description: string | null;
  duration_minutes: number;
  total_questions: number;
  total_marks: number;
  status: string;
  scheduled_start: string | null;
  scheduled_end: string | null;
  subject_id: string | null;
  class_id: string | null;
  results_published: boolean;
};

export type ExamAssignmentRow = {
  id: string;
  exam_id: string;
  status: string;
  assigned_at: string;
  exam: ExamSummary;
};

/**
 * Fetch the student's assigned exams.
 * Relies on RLS: exam_assignments_student_read + exams_student_read.
 */
export function useStudentExams() {
  const { session } = useAuth();
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !session?.userId) return [];
    // Resolve pupil ID first
    const { data: pupil } = await sb
      .from("pupils")
      .select("id")
      .eq("student_user_id", session.userId)
      .limit(1)
      .single();
    if (!pupil) return [];
    const { data, error } = await sb
      .from("exam_assignments")
      .select(`
        id,
        exam_id,
        status,
        assigned_at,
        exam:exams (
          id, title, description, duration_minutes, total_questions,
          total_marks, status, scheduled_start, scheduled_end,
          subject_id, class_id, results_published
        )
      `)
      .eq("pupil_id", pupil.id)
      .order("assigned_at", { ascending: false });
    if (error || !data) return [];
    return data as unknown as ExamAssignmentRow[];
  }, [session?.userId]);
}

/**
 * Fetch the student's exam results (published only — RLS enforced).
 */
export function useStudentResults() {
  const { session } = useAuth();
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !session?.userId) return [];
    const { data: pupil } = await sb
      .from("pupils")
      .select("id")
      .eq("student_user_id", session.userId)
      .limit(1)
      .single();
    if (!pupil) return [];
    const { data, error } = await sb
      .from("exam_results")
      .select(`
        id, score, total_marks, percentage, passed, published,
        exam:exams (id, title, show_results, allow_review )
      `)
      .eq("pupil_id", pupil.id)
      .eq("published", true)
      .order("created_at", { ascending: false });
    if (error || !data) return [];
    return data as unknown as {
      id: string;
      score: number;
      total_marks: number;
      percentage: number;
      passed: boolean;
      published: boolean;
      exam: { id: string; title: string; show_results: boolean; allow_review: boolean };
    }[];
  }, [session?.userId]);
}
