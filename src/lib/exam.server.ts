/**
 * CBT Exam server functions — server-authoritative exam lifecycle.
 *
 * All scoring, result computation, and ownership validation happens here
 * using the service role client. The client NEVER sends scores or correct
 * answers — only the selected option ID or answer text.
 *
 * Functions:
 *   - startExam: creates an attempt for an assigned pupil
 *   - saveAnswer: persists a single answer (validates ownership + active attempt)
 *   - submitExam: grades the attempt server-side, creates result
 *   - getExamForStudent: returns exam + questions WITHOUT correct answers
 *   - publishResults: owner/principal publishes results
 */

import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireAuth, type AuthUser } from "./auth-guard.server";

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

type ExamQuestion = {
  id: string;
  question_text: string;
  question_type: "mcq" | "true_false" | "short_answer";
  marks: number;
  question_order: number;
  explanation: string | null;
};

type StudentOption = {
  id: string;
  question_id: string;
  option_text: string;
  option_order: number;
};

export type StartExamResult =
  | { ok: true; attemptId: string; expiresAt: string; durationMinutes: number }
  | { ok: false; error: string };

export type SaveAnswerResult =
  | { ok: true }
  | { ok: false; error: string };

export type SubmitExamResult =
  | { ok: true; score: number; totalMarks: number; percentage: number; passed: boolean; resultsPublished: boolean }
  | { ok: false; error: string };

export type StudentExamPayload = {
  exam: {
    id: string;
    title: string;
    description: string | null;
    instructions: string | null;
    duration_minutes: number;
    total_questions: number;
    total_marks: number;
    pass_mark: number;
    scheduled_start: string | null;
    scheduled_end: string | null;
    randomize_questions: boolean;
    randomize_options: boolean;
    show_results: boolean;
    allow_review: boolean;
    results_published: boolean;
    status: string;
  };
  questions: ExamQuestion[];
  options: StudentOption[];
};

/**
 * Resolve the pupil record for the authenticated student user.
 */
async function resolvePupil(sb: ReturnType<typeof svcClient>, userId: string) {
  const { data, error } = await sb
    .from("pupils")
    .select("id, school_id, class_id")
    .eq("student_user_id", userId)
    .limit(1)
    .single();
  if (error || !data) return null;
  return data as { id: string; school_id: string; class_id: string | null };
}

/**
 * Check if the school's subscription is active (not suspended).
 */
async function isSchoolActive(sb: ReturnType<typeof svcClient>, schoolId: string): Promise<boolean> {
  const { data } = await sb
    .from("subscriptions")
    .select("status")
    .eq("school_id", schoolId)
    .limit(1)
    .single();
  if (!data) return true; // No subscription row = allow (trial)
  return data.status !== "suspended";
}

// ============================================================================
// START EXAM
// ============================================================================

export const startExamServer = createServerFn({ method: "POST" })
  .validator((input: { examId: string }) => input)
  .handler(async ({ data }): Promise<StartExamResult> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const user = auth.user;

    if (user.role !== "student") {
      return { ok: false, error: "Only students can start exams." };
    }

    const sb = svcClient();
    const pupil = await resolvePupil(sb, user.userId);
    if (!pupil) return { ok: false, error: "Student record not found." };

    // Verify assignment exists
    const { data: assignment } = await sb
      .from("exam_assignments")
      .select("id, status")
      .eq("exam_id", data.examId)
      .eq("pupil_id", pupil.id)
      .limit(1)
      .single();

    if (!assignment) return { ok: false, error: "You are not assigned to this exam." };

    // Check for existing in-progress attempt
    const { data: existing } = await sb
      .from("exam_attempts")
      .select("id, status, expires_at")
      .eq("exam_id", data.examId)
      .eq("pupil_id", pupil.id)
      .order("attempt_number", { ascending: false })
      .limit(1)
      .single();

    if (existing && existing.status === "in_progress") {
      // Resume existing attempt
      return {
        ok: true,
        attemptId: existing.id,
        expiresAt: existing.expires_at,
        durationMinutes: 0, // remaining time is computed from expires_at
      };
    }

    if (existing && (existing.status === "submitted" || existing.status === "auto_submitted" || existing.status === "graded")) {
      return { ok: false, error: "You have already submitted this exam." };
    }

    // Get exam details for duration
    const { data: exam } = await sb
      .from("exams")
      .select("id, school_id, duration_minutes, status")
      .eq("id", data.examId)
      .limit(1)
      .single();

    if (!exam) return { ok: false, error: "Exam not found." };
    if (exam.status !== "active" && exam.status !== "scheduled") {
      return { ok: false, error: "This exam is not currently available." };
    }

    // Subscription check
    const active = await isSchoolActive(sb, exam.school_id);
    if (!active) return { ok: false, error: "School subscription is suspended." };

    // Cross-school check
    if (pupil.school_id !== exam.school_id) {
      return { ok: false, error: "You do not have access to this exam." };
    }

    // Create attempt
    const startedAt = new Date();
    const expiresAt = new Date(startedAt.getTime() + exam.duration_minutes * 60 * 1000);

    const { data: attempt, error } = await sb
      .from("exam_attempts")
      .insert({
        exam_id: data.examId,
        pupil_id: pupil.id,
        attempt_number: 1,
        started_at: startedAt.toISOString(),
        expires_at: expiresAt.toISOString(),
        status: "in_progress",
      })
      .select("id, expires_at")
      .limit(1)
      .single();

    if (error || !attempt) return { ok: false, error: "Failed to start exam." };

    // Update assignment status
    await sb
      .from("exam_assignments")
      .update({ status: "started" })
      .eq("exam_id", data.examId)
      .eq("pupil_id", pupil.id);

    // Log event
    await sb.from("exam_events").insert({
      exam_id: data.examId,
      attempt_id: attempt.id,
      pupil_id: pupil.id,
      event_type: "exam_started",
    });

    return {
      ok: true,
      attemptId: attempt.id,
      expiresAt: attempt.expires_at,
      durationMinutes: exam.duration_minutes,
    };
  });

// ============================================================================
// SAVE ANSWER
// ============================================================================

export const saveAnswerServer = createServerFn({ method: "POST" })
  .validator(
    (input: {
      attemptId: string;
      questionId: string;
      selectedOptionId: string | null;
      answerText: string | null;
    }) => input,
  )
  .handler(async ({ data }): Promise<SaveAnswerResult> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const user = auth.user;

    if (user.role !== "student") {
      return { ok: false, error: "Only students can save answers." };
    }

    const sb = svcClient();
    const pupil = await resolvePupil(sb, user.userId);
    if (!pupil) return { ok: false, error: "Student record not found." };

    // Verify attempt ownership and active status
    const { data: attempt } = await sb
      .from("exam_attempts")
      .select("id, status, expires_at, exam_id, pupil_id")
      .eq("id", data.attemptId)
      .limit(1)
      .single();

    if (!attempt) return { ok: false, error: "Attempt not found." };
    if (attempt.pupil_id !== pupil.id) return { ok: false, error: "Not your attempt." };
    if (attempt.status !== "in_progress") return { ok: false, error: "Attempt is no longer active." };

    const now = new Date();
    if (now >= new Date(attempt.expires_at)) {
      return { ok: false, error: "Exam time has expired." };
    }

    // Verify question belongs to this exam
    const { data: question } = await sb
      .from("exam_questions")
      .select("id, question_type")
      .eq("id", data.questionId)
      .eq("exam_id", attempt.exam_id)
      .limit(1)
      .single();

    if (!question) return { ok: false, error: "Question does not belong to this exam." };

    // For MCQ/true_false, verify selected option belongs to the question
    if (data.selectedOptionId && question.question_type !== "short_answer") {
      const { data: option } = await sb
        .from("exam_options")
        .select("id")
        .eq("id", data.selectedOptionId)
        .eq("question_id", data.questionId)
        .limit(1)
        .single();
      if (!option) return { ok: false, error: "Invalid option selected." };
    }

    // Upsert answer (students can only set selected_option_id and answer_text)
    const { error } = await sb
      .from("exam_answers")
      .upsert(
        {
          attempt_id: data.attemptId,
          question_id: data.questionId,
          selected_option_id: data.selectedOptionId,
          answer_text: data.answerText,
          is_correct: null,
          marks_awarded: null,
          answered_at: now.toISOString(),
        },
        { onConflict: "attempt_id,question_id" },
      );

    if (error) return { ok: false, error: "Failed to save answer." };

    return { ok: true };
  });

// ============================================================================
// SUBMIT EXAM (server-authoritative scoring)
// ============================================================================

export const submitExamServer = createServerFn({ method: "POST" })
  .validator((input: { attemptId: string }) => input)
  .handler(async ({ data }): Promise<SubmitExamResult> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const user = auth.user;

    if (user.role !== "student") {
      return { ok: false, error: "Only students can submit exams." };
    }

    const sb = svcClient();
    const pupil = await resolvePupil(sb, user.userId);
    if (!pupil) return { ok: false, error: "Student record not found." };

    // Get attempt
    const { data: attempt } = await sb
      .from("exam_attempts")
      .select("id, exam_id, status, expires_at, pupil_id")
      .eq("id", data.attemptId)
      .limit(1)
      .single();

    if (!attempt) return { ok: false, error: "Attempt not found." };
    if (attempt.pupil_id !== pupil.id) return { ok: false, error: "Not your attempt." };
    if (attempt.status !== "in_progress") return { ok: false, error: "Already submitted." };

    const now = new Date();
    const isExpired = now >= new Date(attempt.expires_at);
    const submitStatus = isExpired ? "auto_submitted" : "submitted";

    // Get exam
    const { data: exam } = await sb
      .from("exams")
      .select("id, pass_mark, total_marks, results_published, show_results")
      .eq("id", attempt.exam_id)
      .limit(1)
      .single();

    if (!exam) return { ok: false, error: "Exam not found." };

    // Get all questions
    const { data: questions } = await sb
      .from("exam_questions")
      .select("id, marks, question_type")
      .eq("exam_id", attempt.exam_id);

    if (!questions) return { ok: false, error: "No questions found." };

    // Get all correct options (server-side only)
    const { data: correctOptions } = await sb
      .from("exam_options")
      .select("id, question_id, is_correct")
      .in(
        "question_id",
        questions.map((q) => q.id),
      );

    // Build correct answer map
    const correctMap = new Map<string, string>(); // question_id -> correct_option_id
    for (const opt of correctOptions ?? []) {
      if (opt.is_correct) correctMap.set(opt.question_id, opt.id);
    }

    // Get student's answers
    const { data: answers } = await sb
      .from("exam_answers")
      .select("id, question_id, selected_option_id, answer_text")
      .eq("attempt_id", data.attemptId);

    const answerMap = new Map<string, { selectedOptionId: string | null; answerText: string | null }>();
    for (const a of answers ?? []) {
      answerMap.set(a.question_id, {
        selectedOptionId: a.selected_option_id,
        answerText: a.answer_text,
      });
    }

    // Grade: MCQ and true_false are auto-graded; short_answer is manual (0 marks until graded)
    let score = 0;
    let totalMarks = 0;

    for (const q of questions) {
      totalMarks += q.marks;
      const studentAnswer = answerMap.get(q.id);
      const isCorrect = q.question_type !== "short_answer" && studentAnswer?.selectedOptionId
        ? studentAnswer.selectedOptionId === correctMap.get(q.id)
        : false;

      const marksAwarded = isCorrect ? q.marks : 0;
      score += marksAwarded;

      // Only grade an answer row that actually exists. Unanswered questions
      // still contribute to the exam total, but must not update an undefined id.
      const savedAnswer = answers?.find((a) => a.question_id === q.id);
      if (savedAnswer) {
        const { error: gradeError } = await sb
          .from("exam_answers")
          .update({
            is_correct: isCorrect,
            marks_awarded: marksAwarded,
            updated_at: now.toISOString(),
          })
          .eq("id", savedAnswer.id);
        if (gradeError) {
          return { ok: false, error: "Failed to grade one or more exam answers. Please retry submission." };
        }
      }
    }

    const percentage = totalMarks > 0 ? Math.round((score / totalMarks) * 10000) / 100 : 0;
    const passed = percentage >= exam.pass_mark;

    // Update attempt
    await sb
      .from("exam_attempts")
      .update({
        status: submitStatus,
        submitted_at: now.toISOString(),
        score,
        total_marks: totalMarks,
        percentage,
        passed,
        graded_at: now.toISOString(),
      })
      .eq("id", data.attemptId);

    // Update assignment status
    await sb
      .from("exam_assignments")
      .update({ status: submitStatus === "auto_submitted" ? "auto_submitted" : "graded" })
      .eq("exam_id", attempt.exam_id)
      .eq("pupil_id", pupil.id);

    // Create result
    await sb.from("exam_results").upsert({
      exam_id: attempt.exam_id,
      attempt_id: data.attemptId,
      pupil_id: pupil.id,
      score,
      total_marks: totalMarks,
      percentage,
      passed,
      published: exam.results_published,
    }, { onConflict: "attempt_id" });

    // Log event
    await sb.from("exam_events").insert({
      exam_id: attempt.exam_id,
      attempt_id: data.attemptId,
      pupil_id: pupil.id,
      event_type: submitStatus === "auto_submitted" ? "exam_auto_submitted" : "exam_submitted",
    });

    return {
      ok: true,
      score,
      totalMarks,
      percentage,
      passed,
      resultsPublished: exam.results_published && exam.show_results,
    };
  });

// ============================================================================
// GET EXAM FOR STUDENT (no correct answers)
// ============================================================================

export const getExamForStudentServer = createServerFn({ method: "POST" })
  .validator((input: { examId: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true; payload: StudentExamPayload } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const user = auth.user;

    if (user.role !== "student") {
      return { ok: false, error: "Only students can access this." };
    }

    const sb = svcClient();
    const pupil = await resolvePupil(sb, user.userId);
    if (!pupil) return { ok: false, error: "Student record not found." };

    // Verify assignment
    const { data: assignment } = await sb
      .from("exam_assignments")
      .select("id")
      .eq("exam_id", data.examId)
      .eq("pupil_id", pupil.id)
      .limit(1)
      .single();

    if (!assignment) return { ok: false, error: "Not assigned to this exam." };

    // Get exam
    const { data: exam } = await sb
      .from("exams")
      .select("*")
      .eq("id", data.examId)
      .limit(1)
      .single();

    if (!exam) return { ok: false, error: "Exam not found." };

    // Get questions (without correct answers — exam_options.is_correct not included)
    const { data: questions } = await sb
      .from("exam_questions")
      .select("id, question_text, question_type, marks, question_order, explanation")
      .eq("exam_id", data.examId)
      .order("question_order", { ascending: true });

    // Get options WITHOUT is_correct (using the safe view)
    const { data: options } = await sb
      .from("student_exam_options")
      .select("id, question_id, option_text, option_order")
      .in("question_id", (questions ?? []).map((q) => q.id))
      .order("option_order", { ascending: true });

    return {
      ok: true,
      payload: {
        exam: {
          id: exam.id,
          title: exam.title,
          description: exam.description,
          instructions: exam.instructions,
          duration_minutes: exam.duration_minutes,
          total_questions: exam.total_questions,
          total_marks: exam.total_marks,
          pass_mark: Number(exam.pass_mark),
          scheduled_start: exam.scheduled_start,
          scheduled_end: exam.scheduled_end,
          randomize_questions: exam.randomize_questions,
          randomize_options: exam.randomize_options,
          show_results: exam.show_results,
          allow_review: exam.allow_review,
          results_published: exam.results_published,
          status: exam.status,
        },
        questions: questions ?? [],
        options: options ?? [],
      },
    };
  });

// ============================================================================
// PUBLISH RESULTS (owner/principal only)
// ============================================================================

export const publishResultsServer = createServerFn({ method: "POST" })
  .validator((input: { examId: string; publish: boolean }) => input)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const user = auth.user;

    if (!["owner", "principal", "super_admin", "admin"].includes(user.role)) {
      return { ok: false, error: "Not authorized to publish results." };
    }

    const sb = svcClient();

    // Verify ownership + campus scoping
    const { data: exam } = await sb
      .from("exams")
      .select("id, school_id, campus_id")
      .eq("id", data.examId)
      .limit(1)
      .single();

    if (!exam) return { ok: false, error: "Exam not found." };

    if (user.role !== "super_admin" && user.role !== "admin" && exam.school_id !== user.schoolId) {
      return { ok: false, error: "Cross-school access denied." };
    }

    // Campus-restricted principal: must belong to the exam's campus
    if (user.role === "principal" && user.campusId && exam.campus_id !== user.campusId) {
      return { ok: false, error: "You can only publish results for exams on your campus." };
    }

    await sb
      .from("exams")
      .update({
        results_published: data.publish,
        status: "closed",
      })
      .eq("id", data.examId);

    // Update all results' published flag
    await sb
      .from("exam_results")
      .update({ published: data.publish })
      .eq("exam_id", data.examId);

    // Log event
    await sb.from("exam_events").insert({
      exam_id: data.examId,
      event_type: data.publish ? "result_published" : "result_unpublished",
      metadata: { by: user.userId },
    });

    return { ok: true };
  });

// ============================================================================
// CREATE EXAM (owner/principal/teacher)
// ============================================================================

export const createExamServer = createServerFn({ method: "POST" })
  .validator(
    (input: {
      schoolId: string;
      campusId: string | null;
      classId: string | null;
      subjectId: string | null;
      termId: string | null;
      title: string;
      description: string | null;
      instructions: string | null;
      durationMinutes: number;
      passMark: number;
      scheduledStart: string | null;
      scheduledEnd: string | null;
      randomizeQuestions: boolean;
      randomizeOptions: boolean;
      showResults: boolean;
      allowReview: boolean;
    }) => input,
  )
  .handler(async ({ data }): Promise<{ ok: true; examId: string } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const user = auth.user;

    if (!["owner", "principal", "teacher", "super_admin", "admin"].includes(user.role)) {
      return { ok: false, error: "Not authorized to create exams." };
    }

    const sb = svcClient();

    // Cross-school check
    if (user.role !== "super_admin" && user.role !== "admin" && data.schoolId !== user.schoolId) {
      return { ok: false, error: "Cross-school access denied." };
    }

    // Subscription check
    const active = await isSchoolActive(sb, data.schoolId);
    if (!active) return { ok: false, error: "School subscription is suspended." };

    // Campus validation:
    // - Campus-restricted principals/teachers can only create exams for their campus.
    // - Owner must select an active campus (campusId must not be null).
    // - Browser-supplied campusId is NEVER trusted for principal/teacher.
    let examCampusId = data.campusId;
    if ((user.role === "principal" || user.role === "teacher") && user.campusId) {
      // Force the user's assigned campus — ignore any browser-supplied value
      examCampusId = user.campusId;
    }

    // An exam must belong to exactly one active campus
    if (!examCampusId) {
      return { ok: false, error: "An exam must belong to an active campus. Select a campus." };
    }

    const { data: campus, error: campErr } = await sb
      .from("campuses")
      .select("id")
      .eq("id", examCampusId)
      .eq("school_id", data.schoolId)
      .is("archived_at", null)
      .maybeSingle();
    if (campErr || !campus) {
      return { ok: false, error: "Selected campus not found or archived." };
    }

    // Class-campus validation: if classId is set, the class campus must match the exam campus
    if (data.classId) {
      const { data: cls } = await sb
        .from("classes")
        .select("id, campus_id")
        .eq("id", data.classId)
        .eq("school_id", data.schoolId)
        .maybeSingle();
      if (!cls) {
        return { ok: false, error: "Selected class not found." };
      }
      if (cls.campus_id && cls.campus_id !== examCampusId) {
        return { ok: false, error: "Exam campus does not match the selected class campus." };
      }
    }

    const { data: exam, error } = await sb
      .from("exams")
      .insert({
        school_id: data.schoolId,
        campus_id: examCampusId,
        class_id: data.classId,
        subject_id: data.subjectId,
        term_id: data.termId,
        title: data.title,
        description: data.description,
        instructions: data.instructions,
        duration_minutes: data.durationMinutes,
        pass_mark: data.passMark,
        status: "draft",
        scheduled_start: data.scheduledStart,
        scheduled_end: data.scheduledEnd,
        randomize_questions: data.randomizeQuestions,
        randomize_options: data.randomizeOptions,
        show_results: data.showResults,
        allow_review: data.allowReview,
        created_by: user.userId,
      })
      .select("id")
      .limit(1)
      .single();

    if (error || !exam) return { ok: false, error: "Failed to create exam." };

    return { ok: true, examId: exam.id };
  });

// ============================================================================
// ADD QUESTION (with options)
// ============================================================================

export const addQuestionServer = createServerFn({ method: "POST" })
  .validator(
    (input: {
      examId: string;
      questionText: string;
      questionType: "mcq" | "true_false" | "short_answer";
      marks: number;
      explanation: string | null;
      options: { text: string; isCorrect: boolean }[];
    }) => input,
  )
  .handler(async ({ data }): Promise<{ ok: true; questionId: string } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const user = auth.user;

    if (!["owner", "principal", "teacher", "super_admin", "admin"].includes(user.role)) {
      return { ok: false, error: "Not authorized." };
    }

    const sb = svcClient();

    // Verify exam ownership + campus
    const { data: exam } = await sb
      .from("exams")
      .select("id, school_id, campus_id")
      .eq("id", data.examId)
      .limit(1)
      .single();

    if (!exam) return { ok: false, error: "Exam not found." };
    if (user.role !== "super_admin" && user.role !== "admin" && exam.school_id !== user.schoolId) {
      return { ok: false, error: "Cross-school access denied." };
    }

    // Campus-restricted principal/teacher: must belong to the exam's campus
    if ((user.role === "principal" || user.role === "teacher") && user.campusId) {
      if (!exam.campus_id || exam.campus_id !== user.campusId) {
        return { ok: false, error: "You can only add questions to exams on your campus." };
      }
    }

    // Get next order
    const { count } = await sb
      .from("exam_questions")
      .select("*", { count: "exact", head: true })
      .eq("exam_id", data.examId);

    const { data: question, error } = await sb
      .from("exam_questions")
      .insert({
        exam_id: data.examId,
        question_text: data.questionText,
        question_type: data.questionType,
        marks: data.marks,
        question_order: count ?? 0,
        explanation: data.explanation,
      })
      .select("id")
      .limit(1)
      .single();

    if (error || !question) return { ok: false, error: "Failed to create question." };

    // Insert options
    if (data.options.length > 0) {
      const optionRows = data.options.map((o, i) => ({
        question_id: question.id,
        option_text: o.text,
        option_order: i,
        is_correct: o.isCorrect,
      }));
      const { error: optErr } = await sb.from("exam_options").insert(optionRows);
      if (optErr) return { ok: false, error: "Failed to create options." };
    }

    // Update exam totals
    const { data: questions } = await sb.from("exam_questions").select("marks").eq("exam_id", data.examId);
    const totalMarks = (questions ?? []).reduce((sum, q) => sum + q.marks, 0);
    await sb
      .from("exams")
      .update({ total_questions: questions?.length ?? 0, total_marks: totalMarks })
      .eq("id", data.examId);

    return { ok: true, questionId: question.id };
  });

// ============================================================================
// ASSIGN EXAM TO CLASS (server-side resolution)
// ============================================================================

export const assignExamServer = createServerFn({ method: "POST" })
  .validator(
    (input: { examId: string; classId: string | null; pupilIds: string[] | null }) => input,
  )
  .handler(async ({ data }): Promise<{ ok: true; count: number } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const user = auth.user;

    if (!["owner", "principal", "teacher", "super_admin", "admin"].includes(user.role)) {
      return { ok: false, error: "Not authorized." };
    }

    const sb = svcClient();

    // Verify exam ownership + campus
    const { data: exam } = await sb
      .from("exams")
      .select("id, school_id, campus_id, class_id")
      .eq("id", data.examId)
      .limit(1)
      .single();

    if (!exam) return { ok: false, error: "Exam not found." };
    if (user.role !== "super_admin" && user.role !== "admin" && exam.school_id !== user.schoolId) {
      return { ok: false, error: "Cross-school access denied." };
    }

    // Campus-restricted principal/teacher: must belong to the exam's campus
    if ((user.role === "principal" || user.role === "teacher") && user.campusId) {
      if (!exam.campus_id || exam.campus_id !== user.campusId) {
        return { ok: false, error: "You can only assign exams on your campus." };
      }
    }

    // If a class is specified, verify it belongs to the same campus as the exam
    if (data.classId) {
      const { data: cls } = await sb
        .from("classes")
        .select("id, campus_id")
        .eq("id", data.classId)
        .eq("school_id", exam.school_id)
        .maybeSingle();
      if (!cls) return { ok: false, error: "Class not found." };
      if (cls.campus_id && exam.campus_id && cls.campus_id !== exam.campus_id) {
        return { ok: false, error: "Cannot assign an exam to a class on a different campus." };
      }
    }

    // Resolve pupil IDs
    let pupilIds: string[] = [];
    if (data.pupilIds && data.pupilIds.length > 0) {
      pupilIds = data.pupilIds;
    } else if (data.classId) {
      // Resolve all active pupils in the class
      const { data: pupils } = await sb
        .from("pupils")
        .select("id")
        .eq("school_id", exam.school_id)
        .eq("class_id", data.classId)
        .eq("active", true);
      pupilIds = (pupils ?? []).map((p) => p.id);
    } else {
      // Assign to all active pupils in the exam's campus (not school-wide)
      if (exam.campus_id) {
        const { data: pupils } = await sb
          .from("pupils")
          .select("id")
          .eq("school_id", exam.school_id)
          .eq("campus_id", exam.campus_id)
          .eq("active", true);
        pupilIds = (pupils ?? []).map((p) => p.id);
      } else {
        const { data: pupils } = await sb
          .from("pupils")
          .select("id")
          .eq("school_id", exam.school_id)
          .eq("active", true);
        pupilIds = (pupils ?? []).map((p) => p.id);
      }
    }

    // Verify all pupils belong to the same school AND same campus as the exam
    if (pupilIds.length > 0) {
      let query = sb
        .from("pupils")
        .select("id, campus_id")
        .in("id", pupilIds)
        .eq("school_id", exam.school_id);
      if (exam.campus_id) {
        query = query.eq("campus_id", exam.campus_id);
      }
      const { data: validPupils } = await query;
      if (validPupils && validPupils.length < pupilIds.length) {
        return { ok: false, error: "Some pupils belong to a different campus." };
      }
      pupilIds = (validPupils ?? []).map((p) => p.id);
    }

    // Insert assignments (upsert to avoid duplicates)
    if (pupilIds.length > 0) {
      const rows = pupilIds.map((pid) => ({
        exam_id: data.examId,
        pupil_id: pid,
      }));
      const { error } = await sb
        .from("exam_assignments")
        .upsert(rows, { onConflict: "exam_id,pupil_id", ignoreDuplicates: true });
      if (error) return { ok: false, error: "Failed to assign exam." };
    }

    return { ok: true, count: pupilIds.length };
  });
