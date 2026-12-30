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
/**
 * Owners do not manage exams. An owner who is ALSO the principal (a second,
 * school-wide principal role on the same account) acts as a principal here;
 * a plain owner keeps the "owner" role and is refused by the role checks.
 */
async function examActor(user: AuthUser): Promise<AuthUser> {
  if (user.role !== "owner" || !user.schoolId) return user;
  const { data } = await svcClient()
    .from("user_roles")
    .select("id")
    .eq("user_id", user.userId)
    .eq("school_id", user.schoolId)
    .eq("role", "principal")
    .is("campus_id", null)
    .limit(1);
  return (data?.length ?? 0) > 0 ? { ...user, role: "principal" } : user;
}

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


// Scores attempts whose time ran out but were never submitted (student closed the tab,
// lost power or data). Without this they stay "in_progress" and have no result.
async function finalizeExpiredAttempts(sb: ReturnType<typeof svcClient>, examId: string) {
  try {
    const nowIso = new Date().toISOString();
    const { data: stale } = await sb
      .from("exam_attempts")
      .select("id, pupil_id")
      .eq("exam_id", examId)
      .eq("status", "in_progress")
      .lt("expires_at", nowIso);
    if (!stale?.length) return;
    const { data: exam } = await sb.from("exams").select("pass_mark, results_published").eq("id", examId).single();
    if (!exam) return;
    const { data: questions } = await sb.from("exam_questions").select("id, marks, question_type").eq("exam_id", examId);
    const qs = questions ?? [];
    const { data: opts } = await sb.from("exam_options").select("id, question_id, is_correct").in("question_id", qs.map((q) => q.id));
    const correct = new Set((opts ?? []).filter((o) => o.is_correct).map((o) => `${o.question_id}:${o.id}`));
    const totalMarks = qs.reduce((n, q) => n + q.marks, 0);
    for (const a of stale) {
      const { data: claimed } = await sb
        .from("exam_attempts")
        .update({ status: "auto_submitted", submitted_at: nowIso })
        .eq("id", a.id)
        .eq("status", "in_progress")
        .select("id");
      if (!claimed?.length) continue;
      const { data: answers } = await sb.from("exam_answers").select("id, question_id, selected_option_id").eq("attempt_id", a.id);
      let score = 0;
      for (const ans of answers ?? []) {
        const q = qs.find((x) => x.id === ans.question_id);
        const ok = !!q && q.question_type !== "short_answer" && !!ans.selected_option_id && correct.has(`${q.id}:${ans.selected_option_id}`);
        if (ok) score += q!.marks;
        await sb.from("exam_answers").update({ is_correct: ok, marks_awarded: ok ? q!.marks : 0 }).eq("id", ans.id);
      }
      const percentage = totalMarks > 0 ? Math.round((score / totalMarks) * 10000) / 100 : 0;
      const passed = percentage >= Number(exam.pass_mark);
      await sb.from("exam_attempts").update({ score, total_marks: totalMarks, percentage, passed, graded_at: nowIso }).eq("id", a.id);
      await sb.from("exam_assignments").update({ status: "auto_submitted" }).eq("exam_id", examId).eq("pupil_id", a.pupil_id);
      await sb.from("exam_results").upsert(
        { exam_id: examId, attempt_id: a.id, pupil_id: a.pupil_id, score, total_marks: totalMarks, percentage, passed, published: exam.results_published },
        { onConflict: "attempt_id" },
      );
      await sb.from("exam_events").insert({ exam_id: examId, attempt_id: a.id, pupil_id: a.pupil_id, event_type: "exam_auto_submitted" });
    }
  } catch {
    /* best-effort */
  }
}

export const startExamServer = createServerFn({ method: "POST" })
  .validator((input: { examId: string }) => input)
  .handler(async ({ data }): Promise<StartExamResult> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const user = await examActor(auth.user);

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
      .select("id, school_id, duration_minutes, status, scheduled_start, scheduled_end")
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

    // Enforce the scheduled window (server clock)
    const nowMs = Date.now();
    if (exam.scheduled_start && nowMs < new Date(exam.scheduled_start).getTime()) {
      return { ok: false, error: "This exam has not started yet." };
    }
    if (exam.scheduled_end && nowMs > new Date(exam.scheduled_end).getTime()) {
      return { ok: false, error: "This exam window has closed." };
    }

    // Create attempt (never run past the exam window end)
    const startedAt = new Date();
    let expiresMs = startedAt.getTime() + exam.duration_minutes * 60 * 1000;
    if (exam.scheduled_end) expiresMs = Math.min(expiresMs, new Date(exam.scheduled_end).getTime());
    const expiresAt = new Date(expiresMs);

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
    const user = await examActor(auth.user);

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
    const user = await examActor(auth.user);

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

    // Claim the attempt atomically: only one concurrent submit can move it out of
    // "in_progress", so double-taps / retries can never grade or create results twice.
    const { data: claimed, error: claimErr } = await sb
      .from("exam_attempts")
      .update({ status: submitStatus, submitted_at: now.toISOString() })
      .eq("id", data.attemptId)
      .eq("status", "in_progress")
      .select("id");
    if (claimErr) return { ok: false, error: "Could not submit. Please try again." };
    if (!claimed || claimed.length === 0) return { ok: false, error: "Already submitted." };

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
    const correctMap = new Map<string, Set<string>>(); // question_id -> correct option ids
    for (const opt of correctOptions ?? []) {
      if (!opt.is_correct) continue;
      const set = correctMap.get(opt.question_id) ?? new Set<string>();
      set.add(opt.id);
      correctMap.set(opt.question_id, set);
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
        ? (correctMap.get(q.id)?.has(studentAnswer.selectedOptionId) ?? false)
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

/** Deterministic shuffle: the same pupil gets the same order every time (resume-safe), pupils differ. */
function seededShuffle<T>(items: T[], seedText: string): T[] {
  let h = 1779033703 ^ seedText.length;
  for (let i = 0; i < seedText.length; i++) {
    h = Math.imul(h ^ seedText.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  const rand = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export const getExamForStudentServer = createServerFn({ method: "POST" })
  .validator((input: { examId: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true; payload: StudentExamPayload } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const user = await examActor(auth.user);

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

    // Students may only load an exam that is live and inside its window
    if (exam.status !== "active" && exam.status !== "scheduled") {
      return { ok: false, error: "This exam is not currently available." };
    }
    const nowMs = Date.now();
    if (exam.scheduled_start && nowMs < new Date(exam.scheduled_start).getTime()) {
      return { ok: false, error: "This exam has not started yet." };
    }
    if (exam.scheduled_end && nowMs > new Date(exam.scheduled_end).getTime()) {
      return { ok: false, error: "This exam window has closed." };
    }

    // Get questions (without correct answers — exam_options.is_correct not included)
    const { data: questions } = await sb
      .from("exam_questions")
      .select("id, question_text, question_type, marks, question_order")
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
        // Explanations often give the answer away, so they are never sent during the exam.
        questions: (exam.randomize_questions
          ? seededShuffle(questions ?? [], `${pupil.id}:${exam.id}:q`).map((q, i) => ({ ...q, question_order: i }))
          : questions ?? []
        ).map((q) => ({ ...q, explanation: null })),
        options: (() => {
          const all = options ?? [];
          if (!exam.randomize_options) return all;
          const typeOf = new Map((questions ?? []).map((q) => [q.id, q.question_type]));
          const byQ = new Map<string, typeof all>();
          for (const o of all) byQ.set(o.question_id, [...(byQ.get(o.question_id) ?? []), o]);
          const out: typeof all = [];
          for (const [qid, list] of byQ) {
            if (typeOf.get(qid) === "mcq") {
              out.push(...seededShuffle(list, `${pupil.id}:${qid}:o`).map((o, i) => ({ ...o, option_order: i })));
            } else out.push(...list);
          }
          return out;
        })(),
      },
    };
  });

// ============================================================================
// PUBLISH RESULTS (principal only)
// ============================================================================

export const publishResultsServer = createServerFn({ method: "POST" })
  .validator((input: { examId: string; publish: boolean }) => input)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const user = await examActor(auth.user);

    if (!["principal", "super_admin", "admin"].includes(user.role)) {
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

    if (data.publish) await finalizeExpiredAttempts(sb, data.examId);

    const { error: pubErr } = await sb
      .from("exams")
      .update(data.publish ? { results_published: true, status: "closed" } : { results_published: false })
      .eq("id", data.examId);
    if (pubErr) return { ok: false, error: "Could not update the exam. Please try again." };

    // Update all results' published flag
    const { error: resErr } = await sb
      .from("exam_results")
      .update({ published: data.publish })
      .eq("exam_id", data.examId);
    if (resErr) return { ok: false, error: "Could not update the results. Please try again." };

    // Log event
    await sb.from("exam_events").insert({
      exam_id: data.examId,
      event_type: data.publish ? "result_published" : "result_unpublished",
      metadata: { by: user.userId },
    });
    await sb.from("audit_log").insert({ actor: user.userId, school_id: exam.school_id, action: data.publish ? "results_published" : "results_unpublished", entity: "exam", entity_id: data.examId });

    return { ok: true };
  });

// ============================================================================
// SET EXAM STATUS (go live / close / back to draft)
// ============================================================================

export const setExamStatusServer = createServerFn({ method: "POST" })
  .validator((input: { examId: string; status: "draft" | "scheduled" | "active" | "closed" }) => input)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const user = await examActor(auth.user);

    if (!["principal", "teacher", "super_admin", "admin"].includes(user.role)) {
      return { ok: false, error: "Not authorized to change exam status." };
    }
    if (!["draft", "scheduled", "active", "closed"].includes(data.status)) {
      return { ok: false, error: "Invalid status." };
    }

    const sb = svcClient();
    const { data: exam } = await sb
      .from("exams")
      .select("id, school_id, campus_id, class_id, status, created_by, results_published, scheduled_start, scheduled_end, approved_at")
      .eq("id", data.examId)
      .limit(1)
      .maybeSingle();
    if (!exam) return { ok: false, error: "Exam not found." };

    const isPlatform = user.role === "super_admin" || user.role === "admin";
    if (!isPlatform && exam.school_id !== user.schoolId) {
      return { ok: false, error: "Cross-school access denied." };
    }
    if ((user.role === "principal" || user.role === "teacher") && user.campusId && exam.campus_id !== user.campusId) {
      return { ok: false, error: "You can only manage exams on your campus." };
    }
    if (user.role === "teacher" && exam.created_by !== user.userId) {
      return { ok: false, error: "You can only manage exams you created." };
    }
    if (exam.results_published) {
      return { ok: false, error: "Results are already published. Unpublish them before changing the exam." };
    }

    if (data.status === "scheduled" || data.status === "active") {
      if (!exam.approved_at) {
        return { ok: false, error: "The principal must approve this exam before it can go live." };
      }
      const active = await isSchoolActive(sb, exam.school_id);
      if (!active) return { ok: false, error: "School subscription is suspended." };

      const { count: qCount } = await sb
        .from("exam_questions")
        .select("id", { count: "exact", head: true })
        .eq("exam_id", exam.id);
      if (!qCount) return { ok: false, error: "Add at least one question before making the exam available." };

      let { count: aCount } = await sb
        .from("exam_assignments")
        .select("id", { count: "exact", head: true })
        .eq("exam_id", exam.id);
      // Per-class release: an exam tied to a class is given to that class's pupils on start.
      if (!aCount && exam.class_id) {
        const { data: classPupils } = await sb
          .from("pupils")
          .select("id")
          .eq("school_id", exam.school_id)
          .eq("class_id", exam.class_id)
          .eq("active", true);
        const rows = (classPupils ?? []).map((p) => ({ exam_id: exam.id, pupil_id: p.id }));
        if (rows.length > 0) {
          await sb.from("exam_assignments").upsert(rows, { onConflict: "exam_id,pupil_id", ignoreDuplicates: true });
          aCount = rows.length;
        }
      }
      if (!aCount) return { ok: false, error: exam.class_id ? "There are no active pupils in this exam's class." : "Assign the exam to at least one pupil first." };

      if (exam.scheduled_start && exam.scheduled_end && new Date(exam.scheduled_end) <= new Date(exam.scheduled_start)) {
        return { ok: false, error: "The end time must be after the start time." };
      }
    }

    if (data.status === "draft") {
      const { count: attempts } = await sb
        .from("exam_attempts")
        .select("id", { count: "exact", head: true })
        .eq("exam_id", exam.id);
      if (attempts) return { ok: false, error: "Pupils have already started this exam, so it cannot go back to draft." };
    }

    // Going back to draft withdraws the approval: edits need a fresh review.
    const patch: Record<string, unknown> = { status: data.status };
    if (data.status === "active") {
      // The principal pressing Start means "now": a future timetable slot must not block pupils.
      const now = new Date();
      if (!exam.scheduled_start || new Date(exam.scheduled_start) > now) patch["scheduled_start"] = now.toISOString();
      if (exam.scheduled_end && new Date(exam.scheduled_end) <= now) patch["scheduled_end"] = null;
    }
    if (data.status === "draft") Object.assign(patch, { approved_at: null, approved_by: null, submitted_at: null, approval_note: null });
    const { error } = await sb.from("exams").update(patch).eq("id", exam.id);
    if (error) return { ok: false, error: "Could not change the exam status. Please try again." };

    await sb.from("exam_events").insert({
      exam_id: exam.id,
      event_type: `status_${data.status}`,
      metadata: { by: user.userId, from: exam.status },
    });
    if (data.status === "active" || data.status === "closed") {
      await sb.from("audit_log").insert({ actor: user.userId, school_id: exam.school_id, action: data.status === "active" ? "exam_started" : "exam_closed", entity: "exam", entity_id: exam.id });
    }
    return { ok: true };
  });

// ============================================================================
// CREATE EXAM (principal/teacher)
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
    const user = await examActor(auth.user);

    if (!["principal", "teacher", "super_admin", "admin"].includes(user.role)) {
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

/** Shared staff check: loads an exam and verifies school/campus/teacher scope. */
async function loadManageableExam(
  sb: ReturnType<typeof svcClient>,
  user: AuthUser,
  examId: string,
): Promise<
  | { ok: true; exam: { id: string; school_id: string; campus_id: string | null; status: string; created_by: string | null } }
  | { ok: false; error: string }
> {
  // An owner who is also the school-wide principal acts as a principal.
  user = await examActor(user);
  if (!["principal", "teacher", "super_admin", "admin"].includes(user.role)) {
    return { ok: false, error: "Not authorized." };
  }
  const { data: exam } = await sb
    .from("exams")
    .select("id, school_id, campus_id, status, created_by")
    .eq("id", examId)
    .limit(1)
    .maybeSingle();
  if (!exam) return { ok: false, error: "Exam not found." };
  const isPlatform = user.role === "super_admin" || user.role === "admin";
  if (!isPlatform && exam.school_id !== user.schoolId) return { ok: false, error: "Cross-school access denied." };
  if ((user.role === "principal" || user.role === "teacher") && user.campusId && exam.campus_id !== user.campusId) {
    return { ok: false, error: "You can only manage exams on your campus." };
  }
  if (user.role === "teacher" && exam.created_by !== user.userId) {
    return { ok: false, error: "You can only manage exams you created." };
  }
  return { ok: true, exam };
}

async function recalcExamTotals(sb: ReturnType<typeof svcClient>, examId: string) {
  const { data: questions } = await sb.from("exam_questions").select("marks").eq("exam_id", examId);
  const totalMarks = (questions ?? []).reduce((sum, q) => sum + (q.marks ?? 0), 0);
  // Changing questions withdraws any earlier approval.
  await sb.from("exams").update({ total_questions: questions?.length ?? 0, total_marks: totalMarks, approved_at: null, approved_by: null }).eq("id", examId);
}

// ============================================================================
// STAFF VIEW OF QUESTIONS (includes the answer key; browser cannot read is_correct)
// ============================================================================

export const getExamQuestionsStaffServer = createServerFn({ method: "POST" })
  .validator((input: { examId: string }) => input)
  .handler(
    async ({
      data,
    }): Promise<
      | {
          ok: true;
          questions: {
            id: string;
            question_text: string;
            question_type: string;
            marks: number;
            question_order: number;
            explanation: string | null;
            options: { id: string; option_text: string; option_order: number; is_correct: boolean }[];
          }[];
        }
      | { ok: false; error: string }
    > => {
      const auth = await requireAuth();
      if (!auth.ok) return { ok: false, error: auth.error };
      const sb = svcClient();
      const check = await loadManageableExam(sb, auth.user, data.examId);
      if (!check.ok) return check;

      const { data: questions, error } = await sb
        .from("exam_questions")
        .select("id, question_text, question_type, marks, question_order, explanation")
        .eq("exam_id", data.examId)
        .order("question_order", { ascending: true });
      if (error) return { ok: false, error: "Could not load questions." };
      const ids = (questions ?? []).map((q) => q.id);
      const { data: options } = ids.length
        ? await sb
            .from("exam_options")
            .select("id, question_id, option_text, option_order, is_correct")
            .in("question_id", ids)
            .order("option_order", { ascending: true })
        : { data: [] as { id: string; question_id: string; option_text: string; option_order: number; is_correct: boolean }[] };
      return {
        ok: true,
        questions: (questions ?? []).map((q) => ({
          ...q,
          options: (options ?? []).filter((o) => o.question_id === q.id),
        })),
      };
    },
  );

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
    const sb = svcClient();
    const check = await loadManageableExam(sb, auth.user, data.examId);
    if (!check.ok) return check;
    if (check.exam.status !== "draft") {
      return { ok: false, error: "Questions can only be changed while the exam is a draft." };
    }

    // ---- Validation ----
    const text = (data.questionText ?? "").trim();
    if (!text) return { ok: false, error: "Enter the question text." };
    if (text.length > 2000) return { ok: false, error: "The question is too long (max 2000 characters)." };
    if (!["mcq", "true_false", "short_answer"].includes(data.questionType)) {
      return { ok: false, error: "Invalid question type." };
    }
    const marks = Number(data.marks);
    if (!Number.isInteger(marks) || marks < 1 || marks > 100) {
      return { ok: false, error: "Marks must be a whole number from 1 to 100." };
    }

    let options: { text: string; isCorrect: boolean }[] = [];
    if (data.questionType === "true_false") {
      const correctIsTrue = (data.options ?? []).find((o) => o.isCorrect)?.text?.trim().toLowerCase() !== "false";
      options = [
        { text: "True", isCorrect: correctIsTrue },
        { text: "False", isCorrect: !correctIsTrue },
      ];
    } else if (data.questionType === "mcq") {
      options = (data.options ?? [])
        .map((o) => ({ text: (o.text ?? "").trim(), isCorrect: !!o.isCorrect }))
        .filter((o) => o.text.length > 0);
      if (options.length < 2) return { ok: false, error: "A multiple-choice question needs at least 2 options." };
      if (options.length > 8) return { ok: false, error: "A question can have at most 8 options." };
      if (options.filter((o) => o.isCorrect).length !== 1) {
        return { ok: false, error: "Mark exactly one option as the correct answer." };
      }
    }

    // Next order = highest existing + 1 (safe after deletions)
    const { data: last } = await sb
      .from("exam_questions")
      .select("question_order")
      .eq("exam_id", data.examId)
      .order("question_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    const nextOrder = (last?.question_order ?? -1) + 1;

    const { data: question, error } = await sb
      .from("exam_questions")
      .insert({
        exam_id: data.examId,
        question_text: text,
        question_type: data.questionType,
        marks,
        question_order: nextOrder,
        explanation: data.explanation?.trim() || null,
      })
      .select("id")
      .limit(1)
      .single();
    if (error || !question) return { ok: false, error: "Failed to create question." };

    if (options.length > 0) {
      const { error: optErr } = await sb.from("exam_options").insert(
        options.map((o, i) => ({
          question_id: question.id,
          option_text: o.text,
          option_order: i,
          is_correct: o.isCorrect,
        })),
      );
      if (optErr) {
        await sb.from("exam_questions").delete().eq("id", question.id); // no orphan question
        return { ok: false, error: "Failed to save the options. Please try again." };
      }
    }

    await recalcExamTotals(sb, data.examId);
    return { ok: true, questionId: question.id };
  });

export const addQuestionsBulkServer = createServerFn({ method: "POST" })
  .validator(
    (input: {
      examId: string;
      questions: {
        questionText: string;
        questionType: "mcq" | "true_false" | "short_answer";
        marks: number;
        explanation: string | null;
        options: { text: string; isCorrect: boolean }[];
      }[];
    }) => input,
  )
  .handler(async ({ data }): Promise<{ ok: true; added: number; skipped: { index: number; reason: string }[] } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();
    const check = await loadManageableExam(sb, auth.user, data.examId);
    if (!check.ok) return check;
    if (check.exam.status !== "draft") {
      return { ok: false, error: "Questions can only be changed while the exam is a draft." };
    }
    const list = data.questions ?? [];
    if (list.length === 0) return { ok: true, added: 0, skipped: [] };
    if (list.length > 50) return { ok: false, error: "Too many questions in one batch." };

    const skipped: { index: number; reason: string }[] = [];
    const valid: { q: (typeof list)[number]; text: string; marks: number; options: { text: string; isCorrect: boolean }[] }[] = [];
    list.forEach((q, index) => {
      const text = (q.questionText ?? "").trim();
      if (!text) return void skipped.push({ index, reason: "Empty question" });
      if (text.length > 2000) return void skipped.push({ index, reason: "Question too long" });
      if (!["mcq", "true_false", "short_answer"].includes(q.questionType)) return void skipped.push({ index, reason: "Invalid type" });
      const marks = Number(q.marks);
      if (!Number.isInteger(marks) || marks < 1 || marks > 100) return void skipped.push({ index, reason: "Invalid marks" });
      let options: { text: string; isCorrect: boolean }[] = [];
      if (q.questionType === "true_false") {
        const t = (q.options ?? []).find((o) => o.isCorrect)?.text?.trim().toLowerCase() !== "false";
        options = [
          { text: "True", isCorrect: t },
          { text: "False", isCorrect: !t },
        ];
      } else if (q.questionType === "mcq") {
        options = (q.options ?? [])
          .map((o) => ({ text: (o.text ?? "").trim(), isCorrect: !!o.isCorrect }))
          .filter((o) => o.text.length > 0);
        if (options.length < 2 || options.length > 8) return void skipped.push({ index, reason: "Needs 2 to 8 options" });
        if (options.filter((o) => o.isCorrect).length !== 1) return void skipped.push({ index, reason: "Needs exactly one correct option" });
      }
      valid.push({ q, text, marks, options });
    });
    if (valid.length === 0) return { ok: true, added: 0, skipped };

    const { data: last } = await sb
      .from("exam_questions")
      .select("question_order")
      .eq("exam_id", data.examId)
      .order("question_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    let order = (last?.question_order ?? -1) + 1;

    const { data: inserted, error } = await sb
      .from("exam_questions")
      .insert(
        valid.map((v) => ({
          exam_id: data.examId,
          question_text: v.text,
          question_type: v.q.questionType,
          marks: v.marks,
          question_order: order++,
          explanation: v.q.explanation?.trim() || null,
        })),
      )
      .select("id, question_order");
    if (error || !inserted) return { ok: false, error: "Failed to save the questions. Please try again." };

    // Inserted rows come back unordered: match by question_order.
    const byOrder = new Map(inserted.map((r) => [r.question_order as number, r.id as string]));
    const startOrder = order - valid.length;
    const optionRows: { question_id: string; option_text: string; option_order: number; is_correct: boolean }[] = [];
    valid.forEach((v, i) => {
      const qid = byOrder.get(startOrder + i);
      if (!qid) return;
      v.options.forEach((o, oi) => optionRows.push({ question_id: qid, option_text: o.text, option_order: oi, is_correct: o.isCorrect }));
    });
    if (optionRows.length > 0) {
      const { error: optErr } = await sb.from("exam_options").insert(optionRows);
      if (optErr) {
        await sb.from("exam_questions").delete().in("id", inserted.map((r) => r.id));
        return { ok: false, error: "Failed to save the options. Please try again." };
      }
    }
    await recalcExamTotals(sb, data.examId);
    return { ok: true, added: valid.length, skipped };
  });

/** Records an exam-integrity event (left fullscreen, switched tab…) and alerts school management. */
export const logExamEventServer = createServerFn({ method: "POST" })
  .validator((input: { attemptId: string; type: string; detail?: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true; violations: number; autoSubmit: boolean } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();
    const pupil = await resolvePupil(sb, auth.user.userId);
    if (!pupil) return { ok: false, error: "Student record not found." };
    const { data: attempt } = await sb
      .from("exam_attempts")
      .select("id, exam_id, pupil_id, status")
      .eq("id", data.attemptId)
      .eq("pupil_id", pupil.id)
      .maybeSingle();
    if (!attempt) return { ok: false, error: "Attempt not found." };
    if (attempt.status !== "in_progress") return { ok: true, violations: 0, autoSubmit: false };
    const { data: exam } = await sb.from("exams").select("id, title, school_id, campus_id").eq("id", attempt.exam_id).maybeSingle();
    if (!exam) return { ok: false, error: "Exam not found." };
    const { data: pRow } = await sb.from("pupils").select("first_name, last_name").eq("id", pupil.id).maybeSingle();
    const pupilName = `${pRow?.first_name ?? ""} ${pRow?.last_name ?? ""}`.trim() || "A pupil";

    const type = String(data.type ?? "").replace(/[^a-z_]/g, "").slice(0, 40) || "violation";
    await sb.from("exam_events").insert({
      exam_id: attempt.exam_id,
      attempt_id: attempt.id,
      pupil_id: pupil.id,
      event_type: `violation_${type}`,
      metadata: { detail: (data.detail ?? "").slice(0, 200) },
    });
    const { count } = await sb
      .from("exam_events")
      .select("id", { count: "exact", head: true })
      .eq("attempt_id", attempt.id)
      .like("event_type", "violation_%");
    const violations = count ?? 1;

    try {
      const { data: staff } = await sb
        .from("user_roles")
        .select("user_id, role, campus_id")
        .eq("school_id", exam.school_id)
        .in("role", ["principal", "owner"]);
      const ids = (staff ?? [])
        .filter((r) => r.role === "owner" || !r.campus_id || r.campus_id === exam.campus_id)
        .map((r) => r.user_id as string);
      const { notifyUsers } = await import("./messaging.server");
      await notifyUsers({
        schoolId: exam.school_id,
        userIds: ids,
        category: "exam",
        title: `Exam alert: ${pupilName}`,
        body: `${pupilName} left the exam screen (${type.replace(/_/g, " ")}) during "${exam.title}". Warning ${violations} of 3.`,
        link: "/principal/exams",
        dedupeKey: `exam-violation-${attempt.id}-${violations}`,
      });
      // Email the principal on the first warning and when the exam is auto-submitted.
      if (violations === 1 || violations >= 3) {
        const { sendSimpleEmail } = await import("./simple-email.server");
        const principals = (staff ?? []).filter((r) => r.role === "principal" && (!r.campus_id || r.campus_id === exam.campus_id));
        const subject = violations >= 3 ? `Exam auto-submitted: ${pupilName}` : `Exam alert: ${pupilName} left the exam screen`;
        const text = `${pupilName} ${violations >= 3 ? "reached 3 warnings and the exam was submitted automatically" : "left the exam screen"} during "${exam.title}" (${type.replace(/_/g, " ")}).`;
        for (const r of principals) {
          const { data: u } = await sb.auth.admin.getUserById(r.user_id as string);
          const to = u?.user?.email;
          if (to) await sendSimpleEmail({ to, subject, text, html: `<p>${text}</p><p>Open SchoolPay Lite to review.</p>` });
        }
      }
    } catch {
      /* alerts are best-effort */
    }
    return { ok: true, violations, autoSubmit: violations >= 3 };
  });

export const deleteQuestionServer = createServerFn({ method: "POST" })
  .validator((input: { examId: string; questionId: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();
    const check = await loadManageableExam(sb, auth.user, data.examId);
    if (!check.ok) return check;
    if (check.exam.status !== "draft") {
      return { ok: false, error: "Questions can only be removed while the exam is a draft." };
    }
    const { data: q } = await sb
      .from("exam_questions")
      .select("id")
      .eq("id", data.questionId)
      .eq("exam_id", data.examId)
      .maybeSingle();
    if (!q) return { ok: false, error: "Question not found." };
    await sb.from("exam_options").delete().eq("question_id", q.id);
    const { error } = await sb.from("exam_questions").delete().eq("id", q.id);
    if (error) return { ok: false, error: "Could not delete the question." };
    await recalcExamTotals(sb, data.examId);
    return { ok: true };
  });

// ============================================================================
// DELETE EXAM
// ============================================================================

export const deleteExamServer = createServerFn({ method: "POST" })
  .validator((input: { examId: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();
    const check = await loadManageableExam(sb, auth.user, data.examId);
    if (!check.ok) return check;
    const { data: full } = await sb
      .from("exams")
      .select("id, title, status, results_published")
      .eq("id", data.examId)
      .maybeSingle();
    if (!full) return { ok: false, error: "Exam not found." };
    if (full.status === "active") {
      return { ok: false, error: "This exam is running now. Close it first, then delete it." };
    }
    const actor = await examActor(auth.user);
    if (actor.role === "teacher" && full.results_published) {
      return { ok: false, error: "Results are published. Ask the principal to delete this exam." };
    }
    // Attempts, answers, options and events are removed by ON DELETE CASCADE.
    const { error } = await sb.from("exams").delete().eq("id", data.examId);
    if (error) return { ok: false, error: "Could not delete the exam. Please try again." };
    await sb.from("audit_log").insert({
      actor: auth.user.userId,
      school_id: check.exam.school_id,
      action: "exam_deleted",
      entity: "exam",
      entity_id: data.examId,
      meta: { title: full.title, status: full.status },
    });
    return { ok: true };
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
    const user = await examActor(auth.user);

    if (!["principal", "teacher", "super_admin", "admin"].includes(user.role)) {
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


// ============================================================================
// APPROVAL WORKFLOW: teacher submits -> principal approves or returns
// ============================================================================

export const submitExamForApprovalServer = createServerFn({ method: "POST" })
  .validator((input: { examId: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const user = await examActor(auth.user);
    const sb = svcClient();
    const check = await loadManageableExam(sb, user, data.examId);
    if (!check.ok) return check;
    if (check.exam.status !== "draft") return { ok: false, error: "Only a draft can be sent for approval." };
    const { count } = await sb.from("exam_questions").select("id", { count: "exact", head: true }).eq("exam_id", check.exam.id);
    if (!count) return { ok: false, error: "Add at least one question before sending for approval." };
    const { error } = await sb
      .from("exams")
      .update({ status: "pending_approval", submitted_at: new Date().toISOString(), approval_note: null })
      .eq("id", check.exam.id);
    if (error) return { ok: false, error: "Could not send the exam for approval." };
    await sb.from("exam_events").insert({ exam_id: check.exam.id, event_type: "submitted_for_approval", metadata: { by: user.userId } });
    return { ok: true };
  });

export const reviewExamServer = createServerFn({ method: "POST" })
  .validator((input: { examId: string; decision: "approve" | "return"; note?: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    const user = await examActor(auth.user);
    if (!["principal", "super_admin", "admin"].includes(user.role)) {
      return { ok: false, error: "Only the principal can approve exams." };
    }
    const sb = svcClient();
    const check = await loadManageableExam(sb, user, data.examId);
    if (!check.ok) return check;
    // A principal may approve their own exam straight from draft.
    if (!["pending_approval", "draft"].includes(check.exam.status)) {
      return { ok: false, error: "This exam is not waiting for review." };
    }
    const note = (data.note ?? "").trim().slice(0, 500) || null;
    if (data.decision === "return") {
      if (!note) return { ok: false, error: "Tell the teacher what to change." };
      const { error } = await sb.from("exams").update({ status: "draft", approval_note: note, approved_at: null, approved_by: null }).eq("id", check.exam.id);
      if (error) return { ok: false, error: "Could not return the exam." };
    } else {
      const { count } = await sb.from("exam_questions").select("id", { count: "exact", head: true }).eq("exam_id", check.exam.id);
      if (!count) return { ok: false, error: "This exam has no questions yet." };
      const { error } = await sb
        .from("exams")
        .update({ status: "draft", approved_at: new Date().toISOString(), approved_by: user.userId, approval_note: note })
        .eq("id", check.exam.id);
      if (error) return { ok: false, error: "Could not approve the exam." };
    }
    await sb.from("exam_events").insert({
      exam_id: check.exam.id,
      event_type: data.decision === "approve" ? "approved" : "returned",
      metadata: { by: user.userId, self: check.exam.created_by === user.userId },
    });
    return { ok: true };
  });
