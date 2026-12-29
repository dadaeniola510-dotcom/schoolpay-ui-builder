import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  Clock,
  FileQuestion,
  Flag,
  GraduationCap,
  Loader2,
  Send,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";

import {
  getExamForStudentServer,
  logExamEventServer,
  saveAnswerServer,
  startExamServer,
  submitExamServer,
} from "@/lib/exam.server";
import { getSupabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/student/exams/$examId")({
  head: () => ({ meta: [{ title: "Exam — SchoolPay Lite" }] }),
  component: ExamTake,
});

type Phase = "loading" | "instructions" | "exam" | "submitting" | "done";

function ExamTake() {
  const { examId } = Route.useParams();
  const navigate = useNavigate();
  const [phase, setPhase] = useState<Phase>("loading");
  const [error, setError] = useState<string | null>(null);
  const [examData, setExamData] = useState<{
    exam: {
      id: string;
      title: string;
      instructions: string | null;
      duration_minutes: number;
      total_questions: number;
      total_marks: number;
      pass_mark: number;
      show_results: boolean;
      allow_review: boolean;
      status: string;
      results_published: boolean;
    };
    questions: { id: string; question_text: string; question_type: string; marks: number; question_order: number; explanation: string | null }[];
    options: { id: string; question_id: string; option_text: string; option_order: number }[];
  } | null>(null);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [currentQ, setCurrentQ] = useState(0);
  const [answers, setAnswers] = useState<Map<string, { selectedOptionId: string | null; answerText: string | null; marked: boolean }>>(new Map());
  const [timeLeft, setTimeLeft] = useState(0);
  const [result, setResult] = useState<{ score: number; totalMarks: number; percentage: number; passed: boolean; resultsPublished: boolean } | null>(null);
  // Keep one debounce timer per question. A single shared timer can cancel
  // a previous question's pending save when the student moves quickly.
  const saveTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const submittingRef = useRef(false);
  // Lockdown state
  const MAX_VIOLATIONS = 3;
  const [violations, setViolations] = useState(0);
  const [warning, setWarning] = useState<string | null>(null);
  const submitRef = useRef<(auto?: boolean) => void>(() => {});
  const lastViolationAt = useRef(0);

  // Load exam data
  useEffect(() => {
    let cancelled = false;
    setError(null);
    setPhase("loading");
    (async () => {
      try {
        const res = await getExamForStudentServer({ data: { examId } });
        if (cancelled) return;
        if (!res.ok) {
          setError(res.error);
          // The error view is rendered after the loading view, so leave the
          // loading phase or the student will see an infinite spinner.
          setPhase("instructions");
          return;
        }
        setExamData(res.payload);
        setPhase("instructions");
      } catch {
        if (cancelled) return;
        setError("Unable to load this exam. Check your connection and try again.");
        setPhase("instructions");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [examId]);

  // Load existing answers if resuming
  const loadExistingAnswers = useCallback(async (attId: string, qIds: string[]) => {
    const sb = getSupabase();
    if (!sb) return;
    const { data } = await sb
      .from("exam_answers")
      .select("question_id, selected_option_id, answer_text")
      .eq("attempt_id", attId);
    if (data) {
      const m = new Map<string, { selectedOptionId: string | null; answerText: string | null; marked: boolean }>();
      for (const a of data) {
        m.set(a.question_id, {
          selectedOptionId: a.selected_option_id,
          answerText: a.answer_text,
          marked: false,
        });
      }
      // Initialize unanswered questions
      for (const qId of qIds) {
        if (!m.has(qId)) m.set(qId, { selectedOptionId: null, answerText: null, marked: false });
      }
      setAnswers(m);
    }
  }, []);

  // Start exam
  const handleStart = async () => {
    // Must be requested inside the click. iOS Safari has no Fullscreen API: the overlay still locks the page.
    try {
      await document.documentElement.requestFullscreen?.();
    } catch {
      /* not supported */
    }
    setPhase("loading");
    const res = await startExamServer({ data: { examId } });
    if (!res.ok) {
      setError(res.error);
      setPhase("instructions");
      return;
    }
    setAttemptId(res.attemptId);
    setExpiresAt(res.expiresAt);
    if (examData) {
      await loadExistingAnswers(res.attemptId, examData.questions.map((q) => q.id));
    }
    setPhase("exam");
  };

  // Timer
  useEffect(() => {
    if (phase !== "exam" || !expiresAt) return;
    const update = () => {
      const remaining = Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));
      setTimeLeft(remaining);
      if (remaining <= 0) {
        handleSubmit(true);
      }
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, expiresAt]);

  // Save answer (debounced)
  const saveAnswer = useCallback(
    async (questionId: string, selectedOptionId: string | null, answerText: string | null) => {
      if (!attemptId) return;
      const timers = saveTimers.current;
      const existingTimer = timers.get(questionId);
      if (existingTimer) clearTimeout(existingTimer);
      const timer = setTimeout(async () => {
        timers.delete(questionId);
        const result = await saveAnswerServer({
          data: { attemptId, questionId, selectedOptionId, answerText },
        });
        if (!result.ok) toast.error(result.error || "Could not save this answer.");
      }, 800);
      timers.set(questionId, timer);
    },
    [attemptId],
  );

  // Select option
  const selectOption = (questionId: string, optionId: string) => {
    setAnswers((prev) => {
      const m = new Map(prev);
      m.set(questionId, { selectedOptionId: optionId, answerText: null, marked: prev.get(questionId)?.marked ?? false });
      return m;
    });
    saveAnswer(questionId, optionId, null);
  };

  // Toggle mark for review
  const toggleMark = (questionId: string) => {
    setAnswers((prev) => {
      const m = new Map(prev);
      const cur = m.get(questionId) ?? { selectedOptionId: null, answerText: null, marked: false };
      m.set(questionId, { ...cur, marked: !cur.marked });
      return m;
    });
  };

  // Submit
  const handleSubmit = async (auto = false) => {
    if (phase !== "exam" || submittingRef.current) return;
    if (!auto && !confirm("Submit exam? You cannot change your answers after submission.")) return;
    if (!attemptId) {
      toast.error("Your exam session could not be found. Please reload the exam.");
      return;
    }

    // Lock immediately: the timer interval can fire again before React rerenders.
    submittingRef.current = true;
    setPhase("submitting");

    try {
      // Flush the latest local answers before grading. Without this, the
      // 800ms autosave debounce can drop the final answer when a student
      // submits immediately or the exam timer expires.
      for (const timer of saveTimers.current.values()) clearTimeout(timer);
      saveTimers.current.clear();
      const pendingAnswers = Array.from(answers.entries()).filter(
        ([, answer]) => Boolean(answer.selectedOptionId || answer.answerText?.trim()),
      );
      const saved = await Promise.all(
        pendingAnswers.map(([questionId, answer]) =>
          saveAnswerServer({
            data: {
              attemptId,
              questionId,
              selectedOptionId: answer.selectedOptionId,
              answerText: answer.answerText,
            },
          }),
        ),
      );
      const failedSave = saved.find((item) => !item.ok);
      if (failedSave) {
        toast.error(failedSave.error || "Some answers could not be saved. Please try submitting again.");
        submittingRef.current = false;
        setPhase("exam");
        return;
      }

      const res = await submitExamServer({ data: { attemptId } });
      if (!res.ok) {
        toast.error(res.error);
        submittingRef.current = false;
        setPhase("exam");
        return;
      }
      setResult(res);
      setPhase("done");
    } catch {
      toast.error("We could not submit your exam. Check your connection and try again.");
      submittingRef.current = false;
      setPhase("exam");
    }
  };

  submitRef.current = handleSubmit;

  // ---- Lockdown: keep the pupil inside the exam and report every attempt to leave ----
  useEffect(() => {
    if (phase !== "exam" || !attemptId) return;
    const report = (type: string, message: string) => {
      if (submittingRef.current) return;
      const now = Date.now();
      if (now - lastViolationAt.current < 1500) return; // one leave = one violation (blur + hidden fire together)
      lastViolationAt.current = now;
      setWarning(message);
      logExamEventServer({ data: { attemptId, type } })
        .then((r) => {
          if (!r.ok) return;
          setViolations(r.violations);
          if (r.autoSubmit) {
            setWarning("Too many warnings. Your exam has been submitted automatically and the school has been notified.");
            submitRef.current(true);
          }
        })
        .catch(() => {});
    };
    const block = (e: Event) => e.preventDefault();
    const onVisibility = () => {
      if (document.hidden) report("tab_hidden", "You left the exam screen. This has been reported to the school.");
    };
    const onBlur = () => report("window_blur", "You left the exam window. This has been reported to the school.");
    const onFullscreen = () => {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        report("exited_fullscreen", "You exited full screen. This has been reported to the school.");
      }
    };
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const ctrl = e.ctrlKey || e.metaKey;
      if (e.key === "F12" || e.key === "F11" || e.key === "PrintScreen" || (ctrl && ["c", "v", "x", "u", "s", "p", "a", "f"].includes(k)) || (ctrl && e.shiftKey && ["i", "j", "c"].includes(k)) || e.altKey) {
        e.preventDefault();
        if (e.key === "PrintScreen") navigator.clipboard?.writeText("").catch(() => {});
      }
    };
    const onPop = () => {
      history.pushState(null, "", location.href);
      report("back_button", "Going back is not allowed during the exam. This has been reported.");
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    history.pushState(null, "", location.href);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    document.addEventListener("fullscreenchange", onFullscreen);
    document.addEventListener("keydown", onKey, true);
    for (const ev of ["contextmenu", "copy", "cut", "paste", "dragstart", "selectstart"]) {
      document.addEventListener(ev, block, true);
    }
    window.addEventListener("popstate", onPop);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("fullscreenchange", onFullscreen);
      document.removeEventListener("keydown", onKey, true);
      for (const ev of ["contextmenu", "copy", "cut", "paste", "dragstart", "selectstart"]) {
        document.removeEventListener(ev, block, true);
      }
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [phase, attemptId]);

  // Leave fullscreen once the exam is over.
  useEffect(() => {
    if ((phase === "done" || phase === "instructions") && document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
  }, [phase]);

  const returnToExam = async () => {
    try {
      await document.documentElement.requestFullscreen?.();
    } catch {
      /* ignore */
    }
    setWarning(null);
  };

  const formatTime = (s: number) => {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return h > 0 ? `${h}:${m.toString().padStart(2, "0")}:${sec.toString().padStart(2, "0")}` : `${m}:${sec.toString().padStart(2, "0")}`;
  };

  // === LOADING ===
  if (phase === "loading") {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="size-6 animate-spin text-brass-gold" />
      </div>
    );
  }

  // === ERROR ===
  if (error && phase !== "exam" && phase !== "done") {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4">
        <AlertCircle className="size-10 text-red-400" />
        <p className="text-sm text-red-600">{error}</p>
        <button onClick={() => navigate({ to: "/student/exams" })} className="rounded-lg bg-ink-navy px-4 py-2 text-xs text-white">
          Back to Exams
        </button>
      </div>
    );
  }

  // === INSTRUCTIONS ===
  if (phase === "instructions" && examData) {
    const exam = examData.exam;
    return (
      <div className="mx-auto max-w-2xl">
        <div className="rounded-3xl border border-brass-gold/20 bg-white p-8 shadow-sm">
          <h1 className="font-serif text-2xl text-ink-navy">{exam.title}</h1>
          {exam.instructions && <p className="mt-3 text-sm leading-relaxed text-slate-600">{exam.instructions}</p>}
          <div className="mt-6 grid grid-cols-3 gap-4">
            <div className="rounded-xl bg-parchment/50 p-4 text-center">
              <Clock className="mx-auto size-5 text-brass-gold" />
              <p className="mt-2 text-xs text-slate-500">Duration</p>
              <p className="font-serif text-lg text-ink-navy">{exam.duration_minutes} min</p>
            </div>
            <div className="rounded-xl bg-parchment/50 p-4 text-center">
              <FileQuestion className="mx-auto size-5 text-brass-gold" />
              <p className="mt-2 text-xs text-slate-500">Questions</p>
              <p className="font-serif text-lg text-ink-navy">{exam.total_questions}</p>
            </div>
            <div className="rounded-xl bg-parchment/50 p-4 text-center">
              <GraduationCap className="mx-auto size-5 text-brass-gold" />
              <p className="mt-2 text-xs text-slate-500">Total Marks</p>
              <p className="font-serif text-lg text-ink-navy">{exam.total_marks}</p>
            </div>
          </div>
          <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
            <strong>⚠ Important:</strong> Once you start, the timer cannot be paused.
            Your answers are saved automatically. When time expires, the exam auto-submits.
            Submission is final — you cannot retake the exam.
          </div>
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-800">
            <strong>Exam rules:</strong> The exam opens in full screen. Do not leave the screen, switch apps or tabs,
            press back, or copy/paste. Every attempt is reported to school management. After 3 warnings your exam is
            submitted automatically.
          </div>
          <button
            onClick={handleStart}
            className="mt-6 w-full rounded-xl bg-ink-navy py-3 text-sm font-medium text-white transition hover:bg-ink-navy/90"
          >
            Start Exam
          </button>
        </div>
      </div>
    );
  }

  // === SUBMITTING ===
  if (phase === "submitting") {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4">
        <Loader2 className="size-6 animate-spin text-brass-gold" />
        <p className="text-sm text-slate-500">Submitting your exam...</p>
      </div>
    );
  }

  // === DONE ===
  if (phase === "done" && result) {
    return (
      <div className="mx-auto max-w-md">
        <div className="rounded-3xl border border-brass-gold/20 bg-white p-8 text-center shadow-sm">
          <div className={cn("mx-auto flex size-16 items-center justify-center rounded-full", result.passed ? "bg-emerald-50" : "bg-red-50")}>
            {result.passed ? <CheckCircle2 className="size-8 text-emerald-500" /> : <AlertCircle className="size-8 text-red-400" />}
          </div>
          <h2 className="mt-4 font-serif text-xl text-ink-navy">Exam Submitted</h2>
          {result.resultsPublished ? (
            <>
              <p className="mt-1 text-3xl font-bold text-ink-navy">{result.percentage}%</p>
              <p className="text-sm text-slate-500">{result.score} / {result.totalMarks} marks</p>
              <p className={cn("mt-2 text-sm font-medium", result.passed ? "text-emerald-600" : "text-red-600")}>
                {result.passed ? "PASSED" : "FAILED"}
              </p>
            </>
          ) : (
            <p className="mt-4 text-sm text-slate-500">
              Your exam has been submitted. Results will be available when your school publishes them.
            </p>
          )}
          <button
            onClick={() => navigate({ to: "/student/exams" })}
            className="mt-6 w-full rounded-xl bg-ink-navy py-3 text-sm font-medium text-white transition hover:bg-ink-navy/90"
          >
            Back to Exams
          </button>
        </div>
      </div>
    );
  }

  // === EXAM ===
  if (phase === "exam" && examData) {
    const questions = examData.questions;
    const options = examData.options;
    const q = questions[currentQ];
    if (!q) {
      return createPortal(
        <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-4 bg-parchment p-6 text-center">
          <AlertCircle className="size-10 text-amber-500" />
          <p className="max-w-xs text-sm text-slate-600">This exam has no questions yet. Please tell your teacher.</p>
          <button onClick={() => navigate({ to: "/student/exams" })} className="rounded-lg bg-ink-navy px-4 py-2 text-xs text-white">
            Back to Exams
          </button>
        </div>,
        document.body,
      );
    }
    const qOptions = options.filter((o) => o.question_id === q.id);
    const ans = answers.get(q.id);
    const answeredCount = Array.from(answers.values()).filter((a) => a.selectedOptionId || a.answerText).length;
    const markedCount = Array.from(answers.values()).filter((a) => a.marked).length;
    const timeColor = timeLeft < 60 ? "text-red-500" : timeLeft < 300 ? "text-amber-500" : "text-ink-navy";

    // Portal to <body>: an ancestor with a transform/animation makes `fixed`
    // relative to that ancestor, which collapsed the exam to a cut-off strip.
    return createPortal(
      <div className="fixed inset-0 z-[100] select-none overflow-y-auto bg-parchment p-3 lg:p-6" style={{ WebkitUserSelect: "none", WebkitTouchCallout: "none", height: "100dvh" }}>
      {warning && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-ink-navy/95 p-6">
          <div className="max-w-sm rounded-3xl bg-white p-8 text-center shadow-xl">
            <ShieldAlert className="mx-auto size-10 text-red-500" />
            <h2 className="mt-3 font-serif text-xl text-ink-navy">Warning {Math.min(violations || 1, MAX_VIOLATIONS)} of {MAX_VIOLATIONS}</h2>
            <p className="mt-2 text-sm text-slate-600">{warning}</p>
            <p className="mt-2 text-xs text-slate-500">After {MAX_VIOLATIONS} warnings your exam is submitted automatically.</p>
            {violations < MAX_VIOLATIONS && (
              <button onClick={returnToExam} className="mt-5 w-full rounded-xl bg-ink-navy py-3 text-sm font-medium text-white">
                Return to exam
              </button>
            )}
          </div>
        </div>
      )}
      <div className="flex min-h-full flex-col gap-4 lg:flex-row">
        {/* Sidebar: question navigator */}
        <aside className="lg:w-64 shrink-0 rounded-2xl border border-brass-gold/20 bg-white p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="font-serif text-sm text-ink-navy">Questions</span>
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1 text-xs text-emerald-600"><CheckCircle2 className="size-3" /> {answeredCount}</span>
              <span className="flex items-center gap-1 text-xs text-amber-600"><Flag className="size-3" /> {markedCount}</span>
            </div>
          </div>
          <div className="grid grid-cols-5 gap-2 lg:grid-cols-4">
            {questions.map((qq, i) => {
              const a = answers.get(qq.id);
              const isAnswered = a?.selectedOptionId || a?.answerText;
              const isMarked = a?.marked;
              return (
                <button
                  key={qq.id}
                  onClick={() => setCurrentQ(i)}
                  className={cn(
                    "flex h-10 items-center justify-center rounded-lg text-xs font-medium transition",
                    i === currentQ ? "ring-2 ring-brass-gold ring-offset-1" : "",
                    isMarked ? "bg-amber-50 text-amber-700" : isAnswered ? "bg-emerald-50 text-emerald-700" : "bg-slate-50 text-slate-400",
                  )}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>
          <button
            onClick={() => handleSubmit(false)}
            className="mt-4 w-full rounded-xl bg-brass-gold py-2.5 text-xs font-medium text-white transition hover:bg-brass-gold/90"
          >
            <Send className="mr-1 inline size-3.5" /> Submit Exam
          </button>
        </aside>

        {/* Main: question area */}
        <div className="flex-1 rounded-2xl border border-brass-gold/20 bg-white p-6">
          {/* Timer */}
          <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
            <span className="text-xs font-medium text-slate-500">Question {currentQ + 1} of {questions.length} · {q.marks} mark{q.marks !== 1 ? "s" : ""}</span>
            <div className={cn("flex items-center gap-1.5 font-mono text-sm font-semibold", timeColor)}>
              <Clock className="size-4" /> {formatTime(timeLeft)}
            </div>
          </div>

          {/* Question */}
          <p className="font-serif text-lg leading-relaxed text-ink-navy">{q.question_text}</p>

          {/* Options */}
          <div className="mt-6 space-y-3">
            {q.question_type === "short_answer" ? (
              <textarea
                value={ans?.answerText ?? ""}
                onChange={(e) => {
                  setAnswers((prev) => {
                    const m = new Map(prev);
                    m.set(q.id, { selectedOptionId: null, answerText: e.target.value, marked: prev.get(q.id)?.marked ?? false });
                    return m;
                  });
                  saveAnswer(q.id, null, e.target.value);
                }}
                className="w-full rounded-xl border border-slate-200 p-4 text-sm text-ink-navy focus:border-brass-gold focus:outline-none"
                rows={4}
                placeholder="Type your answer..."
              />
            ) : (
              qOptions.map((opt) => {
                const selected = ans?.selectedOptionId === opt.id;
                const letter = String.fromCharCode(65 + opt.option_order);
                return (
                  <button
                    key={opt.id}
                    onClick={() => selectOption(q.id, opt.id)}
                    className={cn(
                      "flex w-full items-start gap-3 rounded-xl border p-4 text-left transition",
                      selected
                        ? "border-brass-gold bg-brass-gold/5"
                        : "border-slate-200 hover:border-brass-gold/40 hover:bg-parchment/30",
                    )}
                  >
                    <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-medium", selected ? "bg-brass-gold text-white" : "bg-slate-100 text-slate-500")}>
                      {letter}
                    </span>
                    <span className="text-sm text-ink-navy">{opt.option_text}</span>
                  </button>
                );
              })
            )}
          </div>

          {/* Nav buttons */}
          <div className="mt-6 flex items-center justify-between">
            <button
              onClick={() => toggleMark(q.id)}
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition",
                ans?.marked ? "bg-amber-50 text-amber-700" : "text-slate-500 hover:bg-slate-50",
              )}
            >
              <Flag className="size-3.5" /> {ans?.marked ? "Unmark" : "Mark for review"}
            </button>
            <div className="flex gap-2">
              <button
                onClick={() => setCurrentQ((c) => Math.max(0, c - 1))}
                disabled={currentQ === 0}
                className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="size-4" /> Prev
              </button>
              {currentQ < questions.length - 1 ? (
                <button
                  onClick={() => setCurrentQ((c) => Math.min(questions.length - 1, c + 1))}
                  className="flex items-center gap-1 rounded-lg bg-ink-navy px-3 py-2 text-xs font-medium text-white transition hover:bg-ink-navy/90"
                >
                  Next <ChevronRight className="size-4" />
                </button>
              ) : (
                <button
                  onClick={() => handleSubmit(false)}
                  className="flex items-center gap-1 rounded-lg bg-brass-gold px-3 py-2 text-xs font-medium text-white transition hover:bg-brass-gold/90"
                >
                  <Send className="size-3.5" /> Submit
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
      </div>,
      document.body,
    );
  }

  return null;
}

