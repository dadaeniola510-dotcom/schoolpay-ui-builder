import { createFileRoute, Link } from "@tanstack/react-router";
import { Clock, FileQuestion, GraduationCap, CheckCircle2, Loader2 } from "lucide-react";

import { PageHeader } from "@/components/student/StudentShell";
import { useStudentExams } from "@/lib/exam-data";

export const Route = createFileRoute("/student/exams")({
  head: () => ({
    meta: [{ title: "Exams — SchoolPay Lite" }],
  }),
  component: StudentExams,
});

function StudentExams() {
  const { data: assignments, loading } = useStudentExams();

  return (
    <div>
      <PageHeader
        title="Examinations"
        subtitle="Your assigned CBT exams and assessments"
      />
      {loading ? (
        <div className="flex items-center gap-2 text-slate-500">
          <Loader2 className="size-4 animate-spin" /> Loading exams...
        </div>
      ) : !assignments || assignments.length === 0 ? (
        <div className="rounded-2xl border border-brass-gold/20 bg-parchment/50 p-12 text-center">
          <FileQuestion className="mx-auto size-10 text-brass-gold/40" strokeWidth={1.4} />
          <p className="mt-4 text-sm text-slate-500">No exams assigned yet.</p>
        </div>
      ) : (
        <div className="grid gap-3">
          {assignments.map((a) => {
            const exam = a.exam;
            const canStart = exam.status === "active" && a.status === "assigned";
            const started = a.status === "started";
            const submitted = a.status === "submitted" || a.status === "auto_submitted" || a.status === "graded";
            return (
              <div
                key={a.id}
                className="flex items-center justify-between rounded-2xl border border-brass-gold/20 bg-white p-5 shadow-sm"
              >
                <div className="space-y-1">
                  <h3 className="font-serif text-lg text-ink-navy">{exam.title}</h3>
                  <div className="flex flex-wrap gap-4 text-xs text-slate-500">
                    <span className="flex items-center gap-1">
                      <Clock className="size-3.5" /> {exam.duration_minutes} min
                    </span>
                    <span className="flex items-center gap-1">
                      <FileQuestion className="size-3.5" /> {exam.total_questions} questions
                    </span>
                    <span className="flex items-center gap-1">
                      <GraduationCap className="size-3.5" /> {exam.total_marks} marks
                    </span>
                    {exam.scheduled_start && (
                      <span className="flex items-center gap-1">
                        📅 {new Date(exam.scheduled_start).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {submitted ? (
                    <span className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
                      <CheckCircle2 className="size-4" /> Submitted
                    </span>
                  ) : started ? (
                    <Link
                      to="/student/exams/$examId"
                      params={{ examId: exam.id }}
                      className="rounded-lg bg-brass-gold px-4 py-2 text-xs font-medium text-white transition hover:bg-brass-gold/90"
                    >
                      Resume Exam
                    </Link>
                  ) : canStart ? (
                    <Link
                      to="/student/exams/$examId"
                      params={{ examId: exam.id }}
                      className="rounded-lg bg-ink-navy px-4 py-2 text-xs font-medium text-white transition hover:bg-ink-navy/90"
                    >
                      Start Exam
                    </Link>
                  ) : (
                    <span className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-medium capitalize text-slate-500">
                      {exam.status}
                    </span>
                  )}
                  {exam.results_published && (
                    <Link
                      to="/student/exams/$examId/results"
                      params={{ examId: exam.id }}
                      className="rounded-lg border border-brass-gold/30 px-3 py-2 text-xs font-medium text-brass-gold transition hover:bg-brass-gold/10"
                    >
                      View Results
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
