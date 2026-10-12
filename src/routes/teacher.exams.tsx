import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  Clock,
  FileQuestion,
  GraduationCap,
  Loader2,
  Plus,
  Users,
  Send,
  Eye,
} from "lucide-react";
import { toast } from "sonner";

import { createExamServer, publishResultsServer, assignExamServer } from "@/lib/exam.server";
import { useSchoolExams, useExamQuestions, useExamAttempts, type ExamRow } from "@/lib/exam-management-data";
import { useAuth } from "@/lib/auth-context";
import { useCampuses, type CampusRow } from "@/lib/supabase-data";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/teacher/exams")({
  head: () => ({ meta: [{ title: "Exams — SchoolPay Lite" }] }),
  component: ExamManagement,
});

const STATUS_COLORS: Record<string, string> = {
  draft: "bg-slate-100 text-slate-600",
  scheduled: "bg-blue-50 text-blue-700",
  active: "bg-emerald-50 text-emerald-700",
  closed: "bg-amber-50 text-amber-700",
  archived: "bg-slate-100 text-slate-400",
};

export function ExamManagement() {
  const { session } = useAuth();
  const { data: exams, loading } = useSchoolExams();
  const { data: campuses } = useCampuses(session?.schoolId ?? null);
  const [tab, setTab] = useState<string>("all");
  const [showCreate, setShowCreate] = useState(false);
  const [selectedExam, setSelectedExam] = useState<ExamRow | null>(null);

  // Owner campus filter: "all" shows every campus; selecting a campus filters
  const [campusFilter, setCampusFilter] = useState<string>("all");
  const campusList = campuses ?? [];
  const isCampusRestricted = !!session?.campusId;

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
          {["all", "draft", "scheduled", "active", "closed"].map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cn(
                "whitespace-nowrap border-b-2 px-4 py-2 text-xs font-medium capitalize transition",
                tab === t ? "border-brass-gold text-brass-gold" : "border-transparent text-slate-400 hover:text-slate-600",
              )}
            >
              {t}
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
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-brass-gold/20 bg-parchment/50 p-12 text-center">
            <FileQuestion className="mx-auto size-10 text-brass-gold/40" strokeWidth={1.4} />
            <p className="mt-4 text-sm text-slate-500">No exams yet. Create your first exam.</p>
          </div>
        ) : (
          <div className="grid gap-3">
            {filtered.map((exam) => (
              <div key={exam.id} className="flex items-center justify-between rounded-2xl border border-brass-gold/20 bg-white p-5 shadow-sm">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-serif text-lg text-ink-navy">{exam.title}</h3>
                    <span className={cn("rounded-md px-2 py-0.5 text-xs font-medium capitalize", STATUS_COLORS[exam.status] ?? "bg-slate-100")}>
                      {exam.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-4 text-xs text-slate-500">
                    <span className="flex items-center gap-1"><Clock className="size-3.5" /> {exam.duration_minutes} min</span>
                    <span className="flex items-center gap-1"><FileQuestion className="size-3.5" /> {exam.total_questions} Q</span>
                    <span className="flex items-center gap-1"><GraduationCap className="size-3.5" /> {exam.total_marks} marks</span>
                    {exam.results_published && <span className="text-emerald-600">Results published</span>}
                    {campusList.length > 1 && exam.campus_id && (
                      <span className="text-slate-400">
                        {campusList.find((c) => c.id === exam.campus_id)?.name ?? "—"}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setSelectedExam(exam)}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
                  >
                    <Eye className="mr-1 inline size-3.5" /> View
                  </button>
                  {exam.status === "closed" && (
                    <button
                      onClick={async () => {
                        const res = await publishResultsServer({ data: { examId: exam.id, publish: !exam.results_published } });
                        if (res.ok) toast.success(exam.results_published ? "Results unpublished" : "Results published");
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
          schoolId={session?.schoolId ?? null}
          campuses={campusList}
          isCampusRestricted={isCampusRestricted}
          userCampusId={session?.campusId ?? null}
        />
      )}

      {/* Exam detail modal */}
      {selectedExam && <ExamDetailModal exam={selectedExam} onClose={() => setSelectedExam(null)} />}
    </div>
  );
}

// ============================================================================
// CREATE EXAM MODAL
// ============================================================================

function CreateExamModal({
  onClose,
  schoolId,
  campuses,
  isCampusRestricted,
  userCampusId,
}: {
  onClose: () => void;
  schoolId: string | null;
  campuses: CampusRow[];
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
  const [saving, setSaving] = useState(false);

  // Campus: for campus-restricted users, always use their campus.
  // For owners, default to the main campus (or first active campus).
  const defaultCampusId = isCampusRestricted
    ? userCampusId
    : campuses.find((c) => c.is_main_campus)?.id ?? campuses[0]?.id ?? "";
  const [campusId, setCampusId] = useState<string>(defaultCampusId ?? "");

  const handleCreate = async () => {
    if (!title.trim() || !schoolId) return;
    setSaving(true);
    const res = await createExamServer({
      data: {
        schoolId,
        campusId: isCampusRestricted ? userCampusId : campusId || null,
        classId: null,
        subjectId: null,
        termId: null,
        title: title.trim(),
        description: description || null,
        instructions: instructions || null,
        durationMinutes: duration,
        passMark: passMark,
        scheduledStart: scheduledStart ? new Date(scheduledStart).toISOString() : null,
        scheduledEnd: scheduledEnd ? new Date(scheduledEnd).toISOString() : null,
        randomizeQuestions: false,
        randomizeOptions: false,
        showResults,
        allowReview,
      },
    });
    setSaving(false);
    if (res.ok) {
      toast.success("Exam created. Add questions next.");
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
          <div className="flex gap-4">
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input type="checkbox" checked={showResults} onChange={(e) => setShowResults(e.target.checked)} /> Show results immediately
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input type="checkbox" checked={allowReview} onChange={(e) => setAllowReview(e.target.checked)} /> Allow review after submission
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

function ExamDetailModal({ exam, onClose }: { exam: ExamRow; onClose: () => void }) {
  const [view, setView] = useState<"questions" | "results" | "assign">("questions");
  const { data: questions } = useExamQuestions(exam.id);
  const { data: attempts } = useExamAttempts(exam.id);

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
            {(questions ?? []).length === 0 ? (
              <p className="text-sm text-slate-500">No questions yet. Add questions from the exam builder.</p>
            ) : (
              (questions ?? []).map((q, i) => (
                <div key={q.id} className="rounded-xl border border-slate-200 p-4">
                  <p className="text-sm font-medium text-ink-navy">Q{i + 1}. {q.question_text}</p>
                  <p className="mt-1 text-xs text-slate-500">{q.question_type} · {q.marks} marks</p>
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

        {view === "assign" && <AssignPanel examId={exam.id} />}

        <div className="mt-6 flex justify-end">
          <button onClick={onClose} className="rounded-lg px-4 py-2 text-sm text-slate-500">Close</button>
        </div>
      </div>
    </div>
  );
}

function AssignPanel({ examId }: { examId: string }) {
  const [assigning, setAssigning] = useState(false);

  const handleAssignAll = async () => {
    setAssigning(true);
    const res = await assignExamServer({ data: { examId, classId: null, pupilIds: null } });
    setAssigning(false);
    if (res.ok) toast.success(`Assigned to ${res.count} students`);
    else toast.error(res.error);
  };

  return (
    <div className="mt-4 space-y-3">
      <p className="text-sm text-slate-600">Assign this exam to all active students on the exam's campus.</p>
      <button
        onClick={handleAssignAll}
        disabled={assigning}
        className="flex items-center gap-1.5 rounded-xl bg-ink-navy px-4 py-2.5 text-sm font-medium text-white transition hover:bg-ink-navy/90 disabled:opacity-40"
      >
        {assigning ? <Loader2 className="size-4 animate-spin" /> : <Users className="size-4" />}
        Assign to All Students
      </button>
    </div>
  );
}
