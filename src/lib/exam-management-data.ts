/**
 * Exam management data hooks — for owner/principal/teacher dashboards.
 * Uses Supabase client with RLS-protected queries.
 */
import { useAuth } from "./auth-context";
import { useAsync } from "./supabase-data";
import { getSupabase } from "./supabase";

export type ExamRow = {
  id: string;
  title: string;
  description: string | null;
  duration_minutes: number;
  total_questions: number;
  total_marks: number;
  pass_mark: number;
  status: string;
  scheduled_start: string | null;
  scheduled_end: string | null;
  results_published: boolean;
  school_id: string;
  campus_id: string | null;
  class_id: string | null;
  subject_id: string | null;
  created_by: string;
  created_at: string;
  submitted_at?: string | null;
  approved_at?: string | null;
  approval_note?: string | null;
};

export type ExamQuestionWithOptions = {
  id: string;
  question_text: string;
  question_type: string;
  marks: number;
  question_order: number;
  explanation: string | null;
  options: {
    id: string;
    option_text: string;
    option_order: number;
    is_correct: boolean;
  }[];
};

export type ExamAttemptRow = {
  id: string;
  exam_id: string;
  pupil_id: string;
  status: string;
  score: number | null;
  total_marks: number | null;
  percentage: number | null;
  passed: boolean | null;
  submitted_at: string | null;
  pupil: { first_name: string; last_name: string };
};

/**
 * Fetch all exams for the staff member's school.
 * RLS: exams_staff_manage ensures school/campus scoping.
 * Campus-restricted principals/teachers only see their own campus exams.
 */
export function useSchoolExams() {
  const { session } = useAuth();
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !session?.schoolId) return [];
    let query = sb
      .from("exams")
      .select("*")
      .eq("school_id", session.schoolId);
    // Campus-restricted principal/teacher: filter to own campus
    if (session.campusId) {
      query = query.eq("campus_id", session.campusId);
    }
    const { data, error } = await query.order("created_at", { ascending: false });
    if (error || !data) return [];
    return data as unknown as ExamRow[];
  }, [session?.schoolId, session?.campusId]);
}

/**
 * Fetch questions + options for an exam (staff view — includes is_correct).
 * RLS: exam_questions_staff_manage + exam_options_staff_read.
 */
export function useExamQuestions(examId: string | null) {
  const { session } = useAuth();
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !examId) return [];
    const { data: questions, error } = await sb
      .from("exam_questions")
      .select("*")
      .eq("exam_id", examId)
      .order("question_order", { ascending: true });
    if (error || !questions) return [];

    const qIds = questions.map((q) => q.id);
    if (qIds.length === 0) return [];

    const { data: options } = await sb
      .from("exam_options")
      .select("id, question_id, option_text, option_order, is_correct")
      .in("question_id", qIds)
      .order("option_order", { ascending: true });

    const optMap = new Map<string, ExamQuestionWithOptions["options"]>();
    for (const o of options ?? []) {
      const arr = optMap.get(o.question_id) ?? [];
      arr.push(o);
      optMap.set(o.question_id, arr);
    }

    return questions.map((q) => ({
      ...q,
      options: optMap.get(q.id) ?? [],
    })) as ExamQuestionWithOptions[];
  }, [examId, session?.schoolId]);
}

/**
 * Fetch attempts/results for an exam (staff view).
 */
export function useExamAttempts(examId: string | null) {
  const { session } = useAuth();
  return useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !examId) return [];
    const { data, error } = await sb
      .from("exam_attempts")
      .select(`
        id, exam_id, pupil_id, status, score, total_marks, percentage, passed, submitted_at,
        pupil:pupils ( first_name, last_name )
      `)
      .eq("exam_id", examId)
      .order("submitted_at", { ascending: false });
    if (error || !data) return [];
    return data as unknown as ExamAttemptRow[];
  }, [examId, session?.schoolId]);
}
