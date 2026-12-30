import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import {
  Clock,
  FileQuestion,
  GraduationCap,
  Loader2,
  Plus,
  Users,
  Send,
  Eye,
  Trash2,
  Play,
  Square,
} from "lucide-react";
import { toast } from "sonner";

import {
  createExamServer,
  publishResultsServer,
  assignExamServer,
  setExamStatusServer,
  submitExamForApprovalServer,
  reviewExamServer,
  addQuestionServer,
  addQuestionsBulkServer,
  deleteQuestionServer,
  deleteExamServer,
  getExamQuestionsStaffServer,
} from "@/lib/exam.server";
import { useSchoolExams, useExamAttempts, type ExamRow, type ExamQuestionWithOptions } from "@/lib/exam-management-data";
import { useAuth } from "@/lib/auth-context";
import { parseQuestions } from "@/lib/question-parser";
import { importQuestionsFromPdfServer, type DraftQuestion } from "@/lib/exam-import.server";
import { useCampuses, useClasses, type CampusRow, type ClassRow } from "@/lib/supabase-data";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/teacher/exams")({
  head: () => ({ meta: [{ title: "Exams — SchoolPay Lite" }] }),
  component: ExamManagement,
});

const STATUS_COLORS: Record<string, string> = {
  draft: "bg-slate-100 text-slate-600",
  pending_approval: "bg-violet-50 text-violet-700",
  scheduled: "bg-blue-50 text-blue-700",
  active: "bg-emerald-50 text-emerald-700",
  closed: "bg-amber-50 text-amber-700",
  archived: "bg-slate-100 text-slate-400",
};

export function ExamManagement() {
  const { session } = useAuth();
  const { data: exams, loading, error: listError, reload } = useSchoolExams();
  const canPublish = session?.role !== "teacher";
  const { data: campuses } = useCampuses(session?.schoolId ?? null);
  const { data: classes } = useClasses(session?.schoolId ?? null);
  const classList = classes ?? [];
  const className = (id: string | null) => classList.find((c) => c.id === id)?.name ?? null;
  const [tab, setTab] = useState<string>("all");
  const [showCreate, setShowCreate] = useState(false);
  const [selectedExam, setSelectedExam] = useState<ExamRow | null>(null);

  // Owner campus filter: "all" shows every campus; selecting a campus filters
  const [campusFilter, setCampusFilter] = useState<string>("all");
  const campusList = campuses ?? [];
  const isCampusRestricted = !!session?.campusId;

  const pendingCount = (exams ?? []).filter((e) => e.status === "pending_approval").length;
  const filtered = (exams ?? [])
    .filter((e) => tab === "all" || e.status === tab)
    .filter((e) => {
      if (isCampusRestricted) return true; // RLS already scopes
      if (campusFilter === "all") return true;
      return e.campus_id === campusFilter;
    });

  return (
    <div>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-serif text-2xl text-ink-navy">Examinations</h1>
          <p className="text-sm text-slate-500">Create and manage CBT exams</p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-1.5 rounded-xl bg-ink-navy px-4 py-2.5 text-sm font-medium text-white transition hover:bg-ink-navy/90"
        >
          <Plus className="size-4" /> Create Exam
        </button>
      </div>

      {/* Tabs + Campus filter */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
        <div className="flex gap-1 overflow-x-auto">
          {["all", ...(canPublish ? ["pending_approval"] : []), "draft", "scheduled", "active", "closed"].map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cn(
                "whitespace-nowrap border-b-2 px-4 py-2 text-xs font-medium capitalize transition",
                tab === t ? "border-brass-gold text-brass-gold" : "border-transparent text-slate-400 hover:text-slate-600",
              )}
            >
              {t === "pending_approval" ? `Needs approval${pendingCount ? ` (${pendingCount})` : ""}` : t}
            </button>
          ))}
        </div>
        {!isCampusRestricted && campusList.length > 1 && (
          <select
            value={campusFilter}
            onChange={(e) => setCampusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600 focus:border-brass-gold focus:outline-none"
          >
            <option value="all">All Campuses</option>
            {campusList.map((c) => (
              <option key={c.id} value={c.id}>{c.name}{c.is_main_campus ? " (Main)" : ""}</option>
            ))}
          </select>
        )}
      </div>

      {/* Exam list */}
      <div className="mt-4">
        {loading ? (
          <div className="flex items-center gap-2 text-slate-500"><Loader2 className="size-4 animate-spin" /> Loading...</div>
        ) : listError ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
            Could not load exams. {listError}{" "}
            <button onClick={() => reload()} className="font-medium underline">Try again</button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-brass-gold/20 bg-parchment/50 p-12 text-center">
            <FileQuestion className="mx-auto size-10 text-brass-gold/40" strokeWidth={1.4} />
            <p className="mt-4 text-sm text-slate-500">No exams yet. Create your first exam.</p>
          </div>
        ) : (
          <div className="grid gap-3">
            {filtered.map((exam) => (
              <div key={exam.id} className="flex flex-col gap-3 rounded-2xl border border-brass-gold/20 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-serif text-lg text-ink-navy">{exam.title}</h3>
                    <span className={cn("rounded-md px-2 py-0.5 text-xs font-medium capitalize", STATUS_COLORS[exam.status] ?? "bg-slate-100")}>
                      {exam.status === "pending_approval" ? "Awaiting approval" : exam.status === "draft" && exam.approved_at ? "Approved" : exam.status}
                    </span>
                  </div>
                  {exam.approval_note && exam.status === "draft" && !exam.approved_at ? (
                    <p className="rounded-md bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800">Returned: {exam.approval_note}</p>
                  ) : null}
                  <div className="flex flex-wrap gap-4 text-xs text-slate-500">
                    <span className="flex items-center gap-1"><Clock className="size-3.5" /> {exam.duration_minutes} min</span>
                    <span className="flex items-center gap-1"><FileQuestion className="size-3.5" /> {exam.total_questions} Q</span>
                    <span className="flex items-center gap-1"><GraduationCap className="size-3.5" /> {exam.total_marks} marks</span>
                    {className(exam.class_id) ? (
                      <span className="rounded-md bg-ink-navy/10 px-2 py-0.5 font-medium text-ink-navy">{className(exam.class_id)}</span>
                    ) : (
                      <span className="rounded-md bg-amber-50 px-2 py-0.5 font-medium text-amber-700">No class set</span>
                    )}
                    {exam.results_published && <span className="text-emerald-600">Results published</span>}
                    {campusList.length > 1 && exam.campus_id && (
                      <span className="text-slate-400">
                        {campusList.find((c) => c.id === exam.campus_id)?.name ?? "—"}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => setSelectedExam(exam)}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
                  >
                    <Eye className="mr-1 inline size-3.5" /> View
                  </button>
                  {exam.status === "draft" && !exam.approved_at && (
                    <>
                      {canPublish && (
                        <button
                          onClick={async () => {
                            const res = await reviewExamServer({ data: { examId: exam.id, decision: "approve" } });
                            if (res.ok) { toast.success("Exam approved"); reload(); } else toast.error(res.error);
                          }}
                          className="rounded-lg bg-violet-600 px-3 py-2 text-xs font-medium text-white transition hover:bg-violet-700"
                        >
                          Approve{exam.created_by === session?.userId ? " my exam" : ""}
                        </button>
                      )}
                      {!canPublish && (
                        <button
                          onClick={async () => {
                            const res = await submitExamForApprovalServer({ data: { examId: exam.id } });
                            if (res.ok) { toast.success("Sent to the principal for approval"); reload(); } else toast.error(res.error);
                          }}
                          className="rounded-lg bg-violet-600 px-3 py-2 text-xs font-medium text-white transition hover:bg-violet-700"
                        >
                          <Send className="mr-1 inline size-3.5" /> Send for approval
                        </button>
                      )}
                    </>
                  )}
                  {exam.status === "pending_approval" && canPublish && (
                    <>
                      <button
                        onClick={async () => {
                          const res = await reviewExamServer({ data: { examId: exam.id, decision: "approve" } });
                          if (res.ok) { toast.success("Exam approved"); reload(); } else toast.error(res.error);
                        }}
                        className="rounded-lg bg-violet-600 px-3 py-2 text-xs font-medium text-white transition hover:bg-violet-700"
                      >
                        Approve
                      </button>
                      <button
                        onClick={async () => {
                          const note = prompt("What should the teacher change?");
                          if (!note) return;
                          const res = await reviewExamServer({ data: { examId: exam.id, decision: "return", note } });
                          if (res.ok) { toast.success("Returned to the teacher"); reload(); } else toast.error(res.error);
                        }}
                        className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
                      >
                        Return
                      </button>
                    </>
                  )}
                  {((exam.status === "draft" && exam.approved_at) || exam.status === "scheduled") && (
                    <button
                      onClick={async () => {
                        const who = className(exam.class_id) ?? "all assigned pupils";
                        if (!confirm(`Start "${exam.title}" now for ${who}? Pupils in ${className(exam.class_id) ?? "the assigned list"} will be able to begin immediately.`)) return;
                        const res = await setExamStatusServer({ data: { examId: exam.id, status: "active" } });
                        if (res.ok) { toast.success(`Exam started for ${who}`); reload(); }
                        else toast.error(res.error);
                      }}
                      className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white transition hover:bg-emerald-700"
                    >
                      <Play className="mr-1 inline size-3.5" /> {className(exam.class_id) ? `Start for ${className(exam.class_id)}` : "Start exam"}
                    </button>
                  )}
                  {exam.status === "active" && (
                    <button
                      onClick={async () => {
                        if (!confirm("Close this exam? Pupils will no longer be able to start it.")) return;
                        const res = await setExamStatusServer({ data: { examId: exam.id, status: "closed" } });
                        if (res.ok) { toast.success("Exam closed"); reload(); }
                        else toast.error(res.error);
                      }}
                      className="rounded-lg bg-amber-600 px-3 py-2 text-xs font-medium text-white transition hover:bg-amber-700"
                    >
                      <Square className="mr-1 inline size-3.5" /> Close Exam
                    </button>
                  )}
                  {exam.status !== "active" && (
                    <button
                      onClick={async () => {
                        const warn = exam.status === "draft" || exam.status === "pending_approval"
                          ? `Delete "${exam.title}"? This cannot be undone.`
                          : `Delete "${exam.title}"? Pupils' attempts and scores for this exam will be deleted too. This cannot be undone.`;
                        if (!confirm(warn)) return;
                        const res = await deleteExamServer({ data: { examId: exam.id } });
                        if (res.ok) { toast.success("Exam deleted"); reload(); }
                        else toast.error(res.error);
                      }}
                      aria-label={`Delete ${exam.title}`}
                      className="rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-600 transition hover:bg-red-50"
                    >
                      <Trash2 className="mr-1 inline size-3.5" /> Delete
                    </button>
                  )}
                  {exam.status === "closed" && canPublish && (
                    <button
                      onClick={async () => {
                        const res = await publishResultsServer({ data: { examId: exam.id, publish: !exam.results_published } });
                        if (res.ok) { toast.success(exam.results_published ? "Results unpublished" : "Results published"); reload(); }
                        else toast.error(res.error);
                      }}
                      className="rounded-lg bg-brass-gold px-3 py-2 text-xs font-medium text-white transition hover:bg-brass-gold/90"
                    >
                      <Send className="mr-1 inline size-3.5" /> {exam.results_published ? "Unpublish" : "Publish Results"}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create exam modal */}
      {showCreate && (
        <CreateExamModal
          onClose={() => setShowCreate(false)}
          onCreated={() => reload()}
          schoolId={session?.schoolId ?? null}
          campuses={campusList}
          classes={classList}
          isCampusRestricted={isCampusRestricted}
          userCampusId={session?.campusId ?? null}
        />
      )}

      {/* Exam detail modal */}
      {selectedExam && <ExamDetailModal exam={selectedExam} className={className(selectedExam.class_id)} onClose={() => setSelectedExam(null)} />}
    </div>
  );
}

// ============================================================================
// CREATE EXAM MODAL
// ============================================================================

function CreateExamModal({
  onClose,
  onCreated,
  schoolId,
  campuses,
  classes,
  isCampusRestricted,
  userCampusId,
}: {
  onClose: () => void;
  onCreated: () => void;
  schoolId: string | null;
  campuses: CampusRow[];
  classes: ClassRow[];
  isCampusRestricted: boolean;
  userCampusId: string | null;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [instructions, setInstructions] = useState("");
  const [duration, setDuration] = useState(60);
  const [passMark, setPassMark] = useState(50);
  const [scheduledStart, setScheduledStart] = useState("");
  const [scheduledEnd, setScheduledEnd] = useState("");
  const [showResults, setShowResults] = useState(false);
  const [allowReview, setAllowReview] = useState(true);
  const [shuffle, setShuffle] = useState(true);
  const [saving, setSaving] = useState(false);

  // Campus: for campus-restricted users, always use their campus.
  // For owners, default to the main campus (or first active campus).
  const defaultCampusId = isCampusRestricted
    ? userCampusId
    : campuses.find((c) => c.is_main_campus)?.id ?? campuses[0]?.id ?? "";
  const [campusId, setCampusId] = useState<string>(defaultCampusId ?? "");
  const [classId, setClassId] = useState<string>("");
  const effectiveCampus = isCampusRestricted ? userCampusId : campusId || null;
  const classChoices = classes.filter((c) => !c.campus_id || !effectiveCampus || c.campus_id === effectiveCampus);

  const handleCreate = async () => {
    if (!title.trim() || !schoolId) return;
    if (!classId) { toast.error("Choose the class this exam is for."); return; }
    setSaving(true);
    const res = await createExamServer({
      data: {
        schoolId,
        campusId: isCampusRestricted ? userCampusId : campusId || null,
        classId,
        subjectId: null,
        termId: null,
        title: title.trim(),
        description: description || null,
        instructions: instructions || null,
        durationMinutes: duration,
        passMark: passMark,
        scheduledStart: scheduledStart ? new Date(scheduledStart).toISOString() : null,
        scheduledEnd: scheduledEnd ? new Date(scheduledEnd).toISOString() : null,
        randomizeQuestions: shuffle,
        randomizeOptions: shuffle,
        showResults,
        allowReview,
      },
    });
    setSaving(false);
    if (res.ok) {
      toast.success("Exam created. Open it and add questions next.");
      onCreated();
      onClose();
    } else {
      toast.error(res.error);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-navy/40 backdrop-blur-sm" onClick={onClose}>
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="font-serif text-xl text-ink-navy">Create New Exam</h2>
        <div className="mt-4 space-y-3">
          {/* Campus selector — hidden for campus-restricted users */}
          {isCampusRestricted ? (
            <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
              Campus: {campuses.find((c) => c.id === userCampusId)?.name ?? "Your campus"}
            </div>
          ) : (
            <div>
              <label className="text-xs font-medium text-slate-600">Campus *</label>
              <select
                value={campusId}
                onChange={(e) => setCampusId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-brass-gold focus:outline-none"
              >
                <option value="">Select campus</option>
                {campuses.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}{c.is_main_campus ? " (Main)" : ""}</option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="text-xs font-medium text-slate-600">Class *</label>
            <select
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-brass-gold focus:outline-none"
            >
              <option value="">Select the class taking this exam</option>
              {classChoices.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-slate-400">Only this class will be able to take the exam when you press Start.</p>
          </div>
          <div>
            <label className="text-xs font-medium text-slate-600">Exam Title *</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-brass-gold focus:outline-none" placeholder="e.g. First Term Mathematics Assessment" />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-600">Description</label>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-brass-gold focus:outline-none" rows={2} />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-600">Instructions</label>
            <textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-brass-gold focus:outline-none" rows={3} placeholder="Read each question carefully..." />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-slate-600">Duration (minutes)</label>
              <input type="number" value={duration} onChange={(e) => setDuration(Number(e.target.value))} min={1} max={300} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-brass-gold focus:outline-none" />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600">Pass Mark (%)</label>
              <input type="number" value={passMark} onChange={(e) => setPassMark(Number(e.target.value))} min={0} max={100} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-brass-gold focus:outline-none" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-slate-600">Scheduled Start</label>
              <input type="datetime-local" value={scheduledStart} onChange={(e) => setScheduledStart(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-brass-gold focus:outline-none" />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600">Scheduled End</label>
              <input type="datetime-local" value={scheduledEnd} onChange={(e) => setScheduledEnd(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-brass-gold focus:outline-none" />
            </div>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input type="checkbox" checked={showResults} onChange={(e) => setShowResults(e.target.checked)} /> Show results immediately
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input type="checkbox" checked={allowReview} onChange={(e) => setAllowReview(e.target.checked)} /> Allow review after submission
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input type="checkbox" checked={shuffle} onChange={(e) => setShuffle(e.target.checked)} /> Shuffle questions and options per pupil
            </label>
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button onClick={onClose} className="rounded-lg px-4 py-2 text-sm text-slate-500">Cancel</button>
          <button onClick={handleCreate} disabled={saving || !title.trim()} className="rounded-lg bg-ink-navy px-4 py-2 text-sm font-medium text-white transition hover:bg-ink-navy/90 disabled:opacity-40">
            {saving ? <Loader2 className="size-4 animate-spin" /> : "Create Exam"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// EXAM DETAIL MODAL (questions + attempts + assign)
// ============================================================================

function ExamDetailModal({ exam, onClose, className }: { exam: ExamRow; onClose: () => void; className?: string | null }) {
  const [view, setView] = useState<"questions" | "results" | "assign">("questions");
  const [questions, setQuestions] = useState<ExamQuestionWithOptions[] | null>(null);
  const [qError, setQError] = useState<string | null>(null);
  const { data: attempts } = useExamAttempts(exam.id);
  const isDraft = exam.status === "draft";

  const loadQuestions = useCallback(async () => {
    try {
      const res = await getExamQuestionsStaffServer({ data: { examId: exam.id } });
      if (res.ok) { setQuestions(res.questions as ExamQuestionWithOptions[]); setQError(null); }
      else setQError(res.error);
    } catch {
      setQError("Could not load questions. Check your connection.");
    }
  }, [exam.id]);
  useEffect(() => { void loadQuestions(); }, [loadQuestions]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-navy/40 backdrop-blur-sm" onClick={onClose}>
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-xl text-ink-navy">{exam.title}</h2>
          <span className={cn("rounded-md px-2 py-0.5 text-xs font-medium capitalize", STATUS_COLORS[exam.status])}>{exam.status}</span>
        </div>

        <div className="mt-4 flex gap-1 border-b border-slate-200">
          {(["questions", "results", "assign"] as const).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={cn("border-b-2 px-3 py-2 text-xs font-medium capitalize transition", view === v ? "border-brass-gold text-brass-gold" : "border-transparent text-slate-400")}
            >
              {v}
            </button>
          ))}
        </div>

        {view === "questions" && (
          <div className="mt-4 space-y-3">
            {qError && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{qError}</p>}
            {questions === null && !qError && <p className="text-sm text-slate-500">Loading questions…</p>}
            {questions !== null && questions.length === 0 && (
              <p className="text-sm text-slate-500">No questions yet. {isDraft ? "Add your first question below." : ""}</p>
            )}
            {(questions ?? []).length > 0 && (
              (questions ?? []).map((q, i) => (
                <div key={q.id} className="rounded-xl border border-slate-200 p-4">
                  <p className="text-sm font-medium text-ink-navy">Q{i + 1}. {q.question_text}</p>
                  <div className="mt-1 flex items-center justify-between">
                    <p className="text-xs text-slate-500">{q.question_type.replace("_", " ")} · {q.marks} marks</p>
                    {isDraft && (
                      <button
                        onClick={async () => {
                          if (!confirm("Delete this question?")) return;
                          const res = await deleteQuestionServer({ data: { examId: exam.id, questionId: q.id } });
                          if (res.ok) { toast.success("Question deleted"); void loadQuestions(); }
                          else toast.error(res.error);
                        }}
                        className="text-xs text-red-500 hover:text-red-700"
                        aria-label="Delete question"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    )}
                  </div>
                  {q.options.length > 0 && (
                    <div className="mt-2 space-y-1">
                      {q.options.map((o, j) => (
                        <div key={o.id} className={cn("flex items-center gap-2 text-xs", o.is_correct ? "text-emerald-600" : "text-slate-500")}>
                          <span className="font-medium">{String.fromCharCode(65 + j)}.</span> {o.option_text}
                          {o.is_correct && <span className="text-emerald-500">✓</span>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
            {isDraft ? (
              <>
                <PdfImport examId={exam.id} onAdded={() => void loadQuestions()} />
                <AddQuestionForm examId={exam.id} onAdded={() => void loadQuestions()} />
              </>
            ) : (
              <p className="text-xs text-slate-400">Questions are locked once an exam is no longer a draft.</p>
            )}
          </div>
        )}

        {view === "results" && (
          <div className="mt-4">
            {(attempts ?? []).length === 0 ? (
              <p className="text-sm text-slate-500">No attempts yet.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2 text-left">Student</th>
                    <th className="py-2 text-right">Score</th>
                    <th className="py-2 text-right">%</th>
                    <th className="py-2 text-center">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {(attempts ?? []).map((a) => (
                    <tr key={a.id} className="border-b border-slate-100">
                      <td className="py-2 text-ink-navy">{a.pupil?.first_name} {a.pupil?.last_name}</td>
                      <td className="py-2 text-right">{a.score ?? "—"}/{a.total_marks ?? "—"}</td>
                      <td className="py-2 text-right">{a.percentage ?? "—"}%</td>
                      <td className="py-2 text-center">
                        {a.passed === true ? "✅" : a.passed === false ? "❌" : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {view === "assign" && <AssignPanel examId={exam.id} classId={exam.class_id} className={className ?? null} />}

        <div className="mt-6 flex justify-end">
          <button onClick={onClose} className="rounded-lg px-4 py-2 text-sm text-slate-500">Close</button>
        </div>
      </div>
    </div>
  );
}

function AssignPanel({ examId, classId, className }: { examId: string; classId: string | null; className: string | null }) {
  const [assigning, setAssigning] = useState(false);

  const handleAssign = async () => {
    setAssigning(true);
    const res = await assignExamServer({ data: { examId, classId, pupilIds: null } });
    setAssigning(false);
    if (res.ok) toast.success(`Assigned to ${res.count} pupil${res.count === 1 ? "" : "s"}`);
    else toast.error(res.error);
  };

  return (
    <div className="mt-4 space-y-3">
      <p className="text-sm text-slate-600">
        {className
          ? `This exam is for ${className}. Pupils in ${className} are added automatically when you press Start, so you only need this to add late joiners.`
          : "This exam has no class set. This assigns every active pupil on the exam's campus."}
      </p>
      <button
        onClick={handleAssign}
        disabled={assigning}
        className="flex items-center gap-1.5 rounded-xl bg-ink-navy px-4 py-2.5 text-sm font-medium text-white transition hover:bg-ink-navy/90 disabled:opacity-40"
      >
        {assigning ? <Loader2 className="size-4 animate-spin" /> : <Users className="size-4" />}
        {className ? `Assign to ${className} now` : "Assign to all pupils"}
      </button>
    </div>
  );
}

// ============================================================================
// ADD QUESTION FORM (multiple choice, true/false, short answer)
// ============================================================================

function AddQuestionForm({ examId, onAdded }: { examId: string; onAdded: () => void }) {
  const [type, setType] = useState<"mcq" | "true_false" | "short_answer">("mcq");
  const [text, setText] = useState("");
  const [marks, setMarks] = useState(1);
  const [explanation, setExplanation] = useState("");
  const [options, setOptions] = useState<string[]>(["", "", "", ""]);
  const [correct, setCorrect] = useState(0);
  const [tfAnswer, setTfAnswer] = useState<"True" | "False">("True");
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setText("");
    setExplanation("");
    setOptions(["", "", "", ""]);
    setCorrect(0);
    setTfAnswer("True");
    setMarks(1);
  };

  const submit = async () => {
    if (!text.trim()) { toast.error("Enter the question text."); return; }
    let payloadOptions: { text: string; isCorrect: boolean }[] = [];
    if (type === "mcq") {
      payloadOptions = options.map((o, i) => ({ text: o, isCorrect: i === correct }));
      const filled = payloadOptions.filter((o) => o.text.trim());
      if (filled.length < 2) { toast.error("Enter at least 2 options."); return; }
      if (!options[correct]?.trim()) { toast.error("The correct answer cannot be an empty option."); return; }
    } else if (type === "true_false") {
      payloadOptions = [{ text: tfAnswer, isCorrect: true }];
    }
    setSaving(true);
    try {
      const res = await addQuestionServer({
        data: {
          examId,
          questionText: text,
          questionType: type,
          marks,
          explanation: explanation || null,
          options: payloadOptions,
        },
      });
      if (res.ok) { toast.success("Question added"); reset(); onAdded(); }
      else toast.error(res.error);
    } catch {
      toast.error("Could not save the question. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  const input = "mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-brass-gold focus:outline-none";

  return (
    <div className="rounded-xl border border-dashed border-brass-gold/40 bg-parchment/40 p-4">
      <h3 className="text-sm font-medium text-ink-navy">Add a question</h3>
      <div className="mt-3 space-y-3">
        <div className="flex flex-wrap gap-2">
          {([["mcq", "Multiple choice"], ["true_false", "True / False"], ["short_answer", "Short answer"]] as const).map(([v, label]) => (
            <button
              key={v}
              type="button"
              onClick={() => setType(v)}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-xs font-medium transition",
                type === v ? "border-brass-gold bg-brass-gold/10 text-brass-gold" : "border-slate-200 text-slate-500",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <div>
          <label className="text-xs font-medium text-slate-600">Question *</label>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={2000} className={input} />
        </div>

        {type === "mcq" && (
          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-600">Options (select the correct one)</label>
            {options.map((o, i) => (
              <div key={i} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="correct-option"
                  checked={correct === i}
                  onChange={() => setCorrect(i)}
                  aria-label={`Option ${String.fromCharCode(65 + i)} is correct`}
                  className="size-4 accent-emerald-600"
                />
                <span className="w-4 text-xs font-medium text-slate-500">{String.fromCharCode(65 + i)}</span>
                <input
                  value={o}
                  onChange={(e) => setOptions((prev) => prev.map((x, j) => (j === i ? e.target.value : x)))}
                  placeholder={`Option ${String.fromCharCode(65 + i)}`}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-brass-gold focus:outline-none"
                />
              </div>
            ))}
          </div>
        )}

        {type === "true_false" && (
          <div>
            <label className="text-xs font-medium text-slate-600">Correct answer</label>
            <div className="mt-1 flex gap-2">
              {(["True", "False"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setTfAnswer(v)}
                  className={cn(
                    "rounded-lg border px-4 py-1.5 text-xs font-medium",
                    tfAnswer === v ? "border-emerald-500 bg-emerald-50 text-emerald-700" : "border-slate-200 text-slate-500",
                  )}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
        )}

        {type === "short_answer" && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
            Short-answer questions are not auto-marked yet, so they score 0 until manual marking is added. Prefer multiple choice or true/false for now.
          </p>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-medium text-slate-600">Marks</label>
            <input type="number" min={1} max={100} value={marks} onChange={(e) => setMarks(Math.max(1, Math.floor(Number(e.target.value) || 1)))} className={input} />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-600">Explanation (shown after results)</label>
            <input value={explanation} onChange={(e) => setExplanation(e.target.value)} className={input} />
          </div>
        </div>
        <button
          type="button"
          onClick={submit}
          disabled={saving}
          className="flex items-center gap-1.5 rounded-xl bg-ink-navy px-4 py-2.5 text-sm font-medium text-white transition hover:bg-ink-navy/90 disabled:opacity-40"
        >
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />} Add question
        </button>
      </div>
    </div>
  );
}


// ============================================================================
// PDF IMPORT: upload a paper, review the draft questions, then add them
// ============================================================================

function PdfImport({ examId, onAdded }: { examId: string; onAdded: () => void }) {
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [drafts, setDrafts] = useState<DraftQuestion[] | null>(null);
  const [mode, setMode] = useState<"paste" | "pdf">("paste");
  const [pasted, setPasted] = useState("");

  const splitPasted = () => {
    const found = parseQuestions(pasted);
    if (found.length === 0) {
      toast.error("No questions found. Start each question with 1. 2. 3. and each option with A. B. C. D.");
      return;
    }
    setDrafts(found);
    setPasted("");
    toast.success(`Found ${found.length} question${found.length === 1 ? "" : "s"}. Check them below.`);
  };

  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) { toast.error("Choose a PDF file."); return; }
    if (file.size > 3 * 1024 * 1024) { toast.error("That PDF is over 3 MB. Split it into smaller parts."); return; }
    setReading(true);
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      let bin = "";
      for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      const res = await importQuestionsFromPdfServer({ data: { examId, base64: btoa(bin) } });
      if (!res.ok) toast.error(res.error);
      else {
        setDrafts(res.questions);
        toast.success(`Found ${res.questions.length} question${res.questions.length === 1 ? "" : "s"}. Check them below.`);
      }
    } catch {
      toast.error("Could not read that file. Check your connection and try again.");
    } finally {
      setReading(false);
    }
  };

  const update = (i: number, patch: Partial<DraftQuestion>) =>
    setDrafts((d) => (d ? d.map((q, j) => (j === i ? { ...q, ...patch } : q)) : d));

  const needAnswer = drafts?.filter((q) => q.type !== "short_answer" && q.correctIndex < 0).length ?? 0;

  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const saveAll = async () => {
    if (!drafts || needAnswer > 0) return;
    setSaving(true);
    const toSave = drafts;
    const payload = toSave.map((q) => ({
      questionText: q.text,
      questionType: q.type,
      marks: q.marks,
      explanation: q.explanation || null,
      options:
        q.type === "mcq"
          ? q.options.map((t, i) => ({ text: t, isCorrect: i === q.correctIndex }))
          : q.type === "true_false"
            ? [{ text: q.correctIndex === 1 ? "False" : "True", isCorrect: true }]
            : [],
    }));
    const CHUNK = 20;
    let added = 0;
    let processed = 0;
    const failed: DraftQuestion[] = [];
    setProgress({ done: 0, total: payload.length });
    try {
      for (let i = 0; i < payload.length; i += CHUNK) {
        const slice = payload.slice(i, i + CHUNK);
        const r = await addQuestionsBulkServer({ data: { examId, questions: slice } });
        if (!r.ok) {
          toast.error(r.error);
          failed.push(...toSave.slice(i));
          break;
        }
        added += r.added;
        const skippedIdx = new Set(r.skipped.map((x) => x.index));
        slice.forEach((_, k) => { if (skippedIdx.has(k)) failed.push(toSave[i + k]!); });
        processed = Math.min(i + CHUNK, payload.length);
        setProgress({ done: processed, total: payload.length });
      }
    } catch {
      toast.error("Connection problem. The questions already added are saved; add the rest again.");
      failed.push(...toSave.slice(processed));
    }
    setSaving(false);
    setProgress(null);
    if (added > 0) { toast.success(`${added} question${added === 1 ? "" : "s"} added`); onAdded(); }
    setDrafts(failed.length === 0 ? null : failed);
    if (failed.length > 0) toast.error(`${failed.length} question${failed.length === 1 ? "" : "s"} could not be added and are still listed below.`);
  };

  return (
    <div className="mb-4 rounded-xl border border-hairline bg-white p-4">
      <h3 className="text-sm font-medium text-ink-navy">Add many questions at once</h3>
      {!drafts ? (
        <div className="mt-2 flex gap-1 rounded-lg bg-slate-100 p-1 text-xs font-medium">
          {([["paste", "Paste text (fastest)"], ["pdf", "Upload PDF"]] as const).map(([k, label]) => (
            <button key={k} type="button" onClick={() => setMode(k)} className={cn("flex-1 rounded-md px-3 py-1.5", mode === k ? "bg-white text-ink-navy shadow-sm" : "text-slate-500")}>
              {label}
            </button>
          ))}
        </div>
      ) : null}
      {!drafts && mode === "paste" ? (
        <div className="mt-3 space-y-2">
          <p className="text-xs text-slate-500">
            Copy the questions from Word or a converted PDF and paste them here. We split them into question, options A to D and answer. Number each question (1. 2. 3.), put options on lines starting A. B. C. D., and add <em>Answer: B</em> under a question or an answer list at the end.
          </p>
          <textarea
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            rows={9}
            placeholder={"1. What is the capital of Nigeria?\nA. Lagos\nB. Abuja\nC. Kano\nD. Ibadan\nAnswer: B\n\n2. Water boils at 100°C. (True/False)\nAnswer: True"}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
          />
          <button type="button" onClick={splitPasted} disabled={pasted.trim().length < 5} className="rounded-xl bg-ink-navy px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50">
            Split into questions
          </button>
        </div>
      ) : null}
      {!drafts && mode === "pdf" ? (
        <p className="mt-2 text-xs text-slate-500">
          We read the PDF and turn it into questions you can check and edit. Typed PDFs work best. If a scanned PDF fails, convert it to Word or text and use "Paste text".
        </p>
      ) : null}
      {!drafts && mode === "pdf" ? (
        <label className="mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 px-4 py-5 text-sm font-medium text-slate-600 hover:bg-slate-50">
          {reading ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
          {reading ? "Reading your PDF… this can take up to a minute" : "Choose a PDF"}
          <input type="file" accept="application/pdf" className="hidden" disabled={reading} onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
      ) : null}
      {drafts ? (
        <div className="mt-3 space-y-3">
          {needAnswer > 0 ? (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
              {needAnswer} question{needAnswer === 1 ? " has" : "s have"} no answer. Pick the correct answer for each marked one.
            </p>
          ) : null}
          {drafts.map((q, i) => (
            <div key={i} className={cn("rounded-lg border p-3", q.type !== "short_answer" && q.correctIndex < 0 ? "border-amber-300" : "border-slate-200")}>
              <div className="flex items-start gap-2">
                <span className="mt-1 text-xs font-semibold text-slate-400">{i + 1}.</span>
                <textarea value={q.text} onChange={(e) => update(i, { text: e.target.value })} rows={2} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm" />
                <button type="button" onClick={() => setDrafts((d) => (d ? d.filter((_, j) => j !== i) : d))} className="text-xs text-red-600" aria-label="Remove question">Remove</button>
              </div>
              {q.type !== "short_answer" ? (
                <div className="mt-2 space-y-1.5 pl-5">
                  {q.options.map((o, oi) => (
                    <label key={oi} className="flex items-center gap-2 text-sm">
                      <input type="radio" name={`c${i}`} checked={q.correctIndex === oi} onChange={() => update(i, { correctIndex: oi })} className="size-4 accent-emerald-600" />
                      {q.type === "mcq" ? (
                        <input value={o} onChange={(e) => update(i, { options: q.options.map((x, k) => (k === oi ? e.target.value : x)) })} className="w-full rounded-lg border border-slate-200 px-2 py-1 text-sm" />
                      ) : (
                        <span>{o}</span>
                      )}
                    </label>
                  ))}
                </div>
              ) : (
                <p className="mt-2 pl-5 text-xs text-slate-500">Short answer (marked by hand).</p>
              )}
              <div className="mt-2 pl-5 text-xs text-slate-500">
                Marks{" "}
                <input type="number" min={1} max={100} value={q.marks} onChange={(e) => update(i, { marks: Math.max(1, Math.floor(Number(e.target.value) || 1)) })} className="w-16 rounded border border-slate-200 px-1.5 py-0.5" />
              </div>
            </div>
          ))}
          {saving && progress ? (
            <div>
              <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-emerald-500 transition-all duration-300" style={{ width: `${Math.max(4, Math.round((progress.done / progress.total) * 100))}%` }} />
              </div>
              <p className="mt-1 text-xs text-slate-500">Saving {progress.done} of {progress.total} questions. Please keep this page open.</p>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={saveAll} disabled={saving || needAnswer > 0 || drafts.length === 0} className="flex items-center gap-1.5 rounded-xl bg-ink-navy px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50">
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />} {saving && progress ? `Adding ${Math.min(progress.done + 1, progress.total)} of ${progress.total}…` : `Add ${drafts.length} question${drafts.length === 1 ? "" : "s"}`}
            </button>
            <button type="button" disabled={saving} onClick={() => setDrafts(null)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-600">Cancel</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
