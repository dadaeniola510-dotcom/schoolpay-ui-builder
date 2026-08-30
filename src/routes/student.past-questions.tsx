import { createFileRoute } from "@tanstack/react-router";
import { ArrowLeft, Check, FileQuestion, PlayCircle, X } from "lucide-react";
import { useMemo, useState } from "react";

import { EmptyState, PageHeader } from "@/components/student/StudentShell";
import {
  sampleQuiz,
  schoolPastQuestions,
  sharedPastQuestions,
  subjects,
  type PastQuestionSet,
} from "@/data/student-mock";

export const Route = createFileRoute("/student/past-questions")({
  head: () => ({
    meta: [
      { title: "Past Questions — SchoolPay Lite" },
      {
        name: "description",
        content: "Revise with past papers from your school or the shared library, or take a quiz.",
      },
      { property: "og:title", content: "Past Questions — SchoolPay Lite" },
      {
        property: "og:description",
        content: "Past papers by subject, exam type and year, plus interactive quiz mode.",
      },
    ],
  }),
  component: PastQuestionsPage,
});

type Tab = "school" | "shared";
type View = { mode: "document" | "quiz"; set: PastQuestionSet } | null;

const examTypes = ["All exam types", "First Term", "Second Term", "Third Term", "BECE", "Mock"];

function DocumentView({ set, onBack }: { set: PastQuestionSet; onBack: () => void }) {
  return (
    <>
      <button
        onClick={onBack}
        className="mb-5 inline-flex items-center gap-1.5 text-sm text-slate hover:text-ink-navy"
      >
        <ArrowLeft className="size-4" /> Back to past questions
      </button>

      <div className="surface-card overflow-hidden">
        <div className="border-b border-hairline bg-ink-navy px-6 py-5">
          <p className="font-display text-2xl text-parchment">{set.title}</p>
          <p className="mt-1 font-mono text-xs text-brass-gold-soft">
            {set.id} · {set.examType} {set.year} · {set.questionCount} questions
          </p>
        </div>
        <div className="space-y-5 px-6 py-7">
          <p className="text-sm text-slate">
            Answer all questions. Shade the correct option on your answer sheet. Time allowed: 1 hour
            30 minutes.
          </p>
          {sampleQuiz.map((q, i) => (
            <div key={q.id} className="border-b border-hairline pb-5 last:border-0 last:pb-0">
              <p className="text-sm font-medium text-ink-navy">
                <span className="font-mono text-slate">{i + 1}.</span> {q.prompt}
              </p>
              <ul className="mt-2 grid gap-1 sm:grid-cols-2">
                {q.options.map((o, oi) => (
                  <li key={o} className="text-sm text-slate">
                    <span className="font-mono text-brass-gold">
                      {String.fromCharCode(65 + oi)}.
                    </span>{" "}
                    {o}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p className="text-center font-mono text-xs text-slate">
            — showing 5 of {set.questionCount} questions —
          </p>
        </div>
      </div>
    </>
  );
}

function QuizView({ set, onBack }: { set: PastQuestionSet; onBack: () => void }) {
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);

  const q = sampleQuiz[index]!;

  const choose = (i: number) => {
    if (picked !== null) return;
    setPicked(i);
    if (i === q.answerIndex) setScore((s) => s + 1);
  };

  const next = () => {
    if (index + 1 >= sampleQuiz.length) {
      setDone(true);
      return;
    }
    setIndex(index + 1);
    setPicked(null);
  };

  const restart = () => {
    setIndex(0);
    setPicked(null);
    setScore(0);
    setDone(false);
  };

  if (done) {
    const pct = Math.round((score / sampleQuiz.length) * 100);
    return (
      <div className="mx-auto max-w-lg">
        <div className="surface-card p-8 text-center">
          <p className="text-[11px] tracking-[0.14em] text-slate uppercase">Quiz complete</p>
          <p className="mt-4 font-mono text-5xl text-deep-emerald">
            {score}/{sampleQuiz.length}
          </p>
          <p className="mt-2 font-display text-2xl text-ink-navy">{pct}%</p>
          <p className="mt-2 text-sm text-slate">
            {pct >= 80
              ? "Strong work. You are ready for this topic."
              : pct >= 50
                ? "A solid start — revise the questions you missed and try again."
                : "Go over the class notes for this topic, then run the quiz again."}
          </p>
          <div className="mt-6 flex justify-center gap-2">
            <button
              onClick={restart}
              className="rounded-lg bg-ink-navy px-4 py-2 text-sm font-medium text-parchment"
            >
              Try again
            </button>
            <button
              onClick={onBack}
              className="rounded-lg border border-hairline px-4 py-2 text-sm text-ink-navy hover:bg-parchment"
            >
              Back to past questions
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <button
        onClick={onBack}
        className="mb-5 inline-flex items-center gap-1.5 text-sm text-slate hover:text-ink-navy"
      >
        <ArrowLeft className="size-4" /> Leave quiz
      </button>

      <div className="mx-auto max-w-2xl">
        <div className="surface-card p-6 sm:p-8">
          <div className="flex items-center justify-between font-mono text-xs text-slate">
            <span>
              Question {index + 1} of {sampleQuiz.length}
            </span>
            <span>
              Score {score}/{sampleQuiz.length}
            </span>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-parchment">
            <div
              className="h-full rounded-full bg-brass-gold transition-all"
              style={{ width: `${((index + 1) / sampleQuiz.length) * 100}%` }}
            />
          </div>

          <h2 className="mt-6 font-display text-2xl text-ink-navy">{q.prompt}</h2>

          <div className="mt-5 grid gap-2.5">
            {q.options.map((o, i) => {
              const isAnswer = i === q.answerIndex;
              const chosen = picked === i;
              let cls = "border-hairline bg-pure-white hover:bg-parchment";
              if (picked !== null && isAnswer)
                cls = "border-deep-emerald bg-deep-emerald/10 text-deep-emerald";
              else if (chosen) cls = "border-destructive bg-destructive/10 text-destructive";

              return (
                <button
                  key={o}
                  onClick={() => choose(i)}
                  disabled={picked !== null}
                  className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition-colors ${cls}`}
                >
                  <span>
                    <span className="mr-2 font-mono text-brass-gold">
                      {String.fromCharCode(65 + i)}
                    </span>
                    {o}
                  </span>
                  {picked !== null && isAnswer && <Check className="size-4" />}
                  {chosen && !isAnswer && <X className="size-4" />}
                </button>
              );
            })}
          </div>

          {picked !== null && (
            <div className="load-fade mt-5 rounded-xl bg-parchment p-4">
              <p className="text-sm font-medium text-ink-navy">
                {picked === q.answerIndex ? "Correct." : "Not quite."}
              </p>
              <p className="mt-1 text-sm text-slate">{q.explanation}</p>
              <button
                onClick={next}
                className="mt-4 rounded-lg bg-ink-navy px-4 py-2 text-sm font-medium text-parchment"
              >
                {index + 1 === sampleQuiz.length ? "See my score" : "Next question"}
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function PastQuestionsPage() {
  const [tab, setTab] = useState<Tab>("school");
  const [subject, setSubject] = useState("All subjects");
  const [examType, setExamType] = useState(examTypes[0]!);
  const [year, setYear] = useState("All years");
  const [view, setView] = useState<View>(null);

  const source = tab === "school" ? schoolPastQuestions : sharedPastQuestions;
  const years = useMemo(
    () => ["All years", ...[...new Set(source.map((s) => String(s.year)))].sort().reverse()],
    [source],
  );

  const filtered = source.filter(
    (s) =>
      (subject === "All subjects" || s.subject === subject) &&
      (examType === examTypes[0] || s.examType === examType) &&
      (year === "All years" || String(s.year) === year),
  );

  if (view) {
    return view.mode === "quiz" ? (
      <QuizView set={view.set} onBack={() => setView(null)} />
    ) : (
      <DocumentView set={view.set} onBack={() => setView(null)} />
    );
  }

  return (
    <>
      <PageHeader
        title="Past Questions"
        subtitle="Read a paper straight through, or take it as a quiz and get marked as you go."
      />

      <div className="mb-6 flex w-fit gap-1 rounded-xl border border-hairline bg-pure-white p-1">
        {(
          [
            ["school", "My School's Papers"],
            ["shared", "Shared Library"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => {
              setTab(key);
              setYear("All years");
            }}
            className={
              tab === key
                ? "rounded-lg bg-ink-navy px-4 py-2 text-sm font-medium text-parchment"
                : "rounded-lg px-4 py-2 text-sm text-slate transition-colors hover:text-ink-navy"
            }
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mb-6 flex flex-wrap gap-3">
        <select
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          aria-label="Filter by subject"
          className="rounded-xl border border-hairline bg-pure-white px-3 py-2.5 text-sm text-ink-navy outline-none focus:border-brass-gold"
        >
          {["All subjects", ...subjects].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select
          value={examType}
          onChange={(e) => setExamType(e.target.value)}
          aria-label="Filter by exam type"
          className="rounded-xl border border-hairline bg-pure-white px-3 py-2.5 text-sm text-ink-navy outline-none focus:border-brass-gold"
        >
          {examTypes.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select
          value={year}
          onChange={(e) => setYear(e.target.value)}
          aria-label="Filter by year"
          className="rounded-xl border border-hairline bg-pure-white px-3 py-2.5 text-sm text-ink-navy outline-none focus:border-brass-gold"
        >
          {years.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={FileQuestion}
          title="No papers match those filters"
          body="Widen your filters, or check the shared library for papers beyond your school."
          action={
            <button
              onClick={() => {
                setSubject("All subjects");
                setExamType(examTypes[0]!);
                setYear("All years");
              }}
              className="rounded-lg bg-ink-navy px-4 py-2 text-sm font-medium text-parchment"
            >
              Clear filters
            </button>
          }
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2">
          {filtered.map((s) => (
            <article key={s.id} className="surface-card flex flex-col p-5">
              <div className="flex flex-wrap gap-2">
                <span className="rounded-full bg-ink-navy px-2.5 py-0.5 text-xs text-parchment">
                  {s.subject}
                </span>
                <span className="rounded-full bg-parchment px-2.5 py-0.5 text-xs text-slate">
                  {s.examType} · {s.year}
                </span>
                {s.hasQuiz && (
                  <span className="rounded-full bg-brass-gold/15 px-2.5 py-0.5 text-xs text-brass-gold">
                    Quiz mode
                  </span>
                )}
              </div>
              <h3 className="mt-3 font-display text-lg leading-snug text-ink-navy">{s.title}</h3>
              <p className="mt-2 font-mono text-xs text-slate">
                {s.id} · {s.questionCount} questions
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  onClick={() => setView({ mode: "document", set: s })}
                  className="rounded-lg bg-ink-navy px-3.5 py-2 text-sm font-medium text-parchment hover:opacity-90"
                >
                  Open paper
                </button>
                {s.hasQuiz && (
                  <button
                    onClick={() => setView({ mode: "quiz", set: s })}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-brass-gold px-3.5 py-2 text-sm font-medium text-ink-navy hover:opacity-90"
                  >
                    <PlayCircle className="size-4" /> Start quiz
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
