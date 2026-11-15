import { createFileRoute } from "@tanstack/react-router";
import { ArrowLeft, Check, FileQuestion, PlayCircle, X } from "lucide-react";
import { useMemo, useState } from "react";

import { EmptyState, PageHeader } from "@/components/student/StudentShell";
import { useAuth } from "@/lib/auth-context";
import { usePastQuestions, useSharedLibraryFiles, type PastQuestionRow } from "@/lib/supabase-data";
import { sampleQuiz } from "@/data/student-mock";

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
type View = { mode: "document" | "quiz"; set: PastQuestionRow } | null;

const TABS: { key: Tab; label: string }[] = [
  { key: "school", label: "My School's Papers" },
  { key: "shared", label: "Shared Library" },
];

function DocumentView({ set, onBack }: { set: PastQuestionRow; onBack: () => void }) {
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
            {set.subject ?? "General"} · {set.level ?? ""} · {set.year ?? ""}
          </p>
        </div>
        <div className="space-y-5 px-6 py-7">
          <p className="text-sm text-slate">
            Answer all questions. Shade the correct option on your answer sheet. Time allowed: 1
            hour 30 minutes.
          </p>
          {set.file_url && (
            <a
              href={set.file_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block rounded-lg bg-ink-navy px-4 py-2 text-sm font-medium text-parchment"
            >
              Open full paper
            </a>
          )}
          {!set.file_url && (
            <p className="text-sm text-slate italic">
              The full paper is not yet uploaded for this entry.
            </p>
          )}
        </div>
      </div>
    </>
  );
}

function QuizView({ onBack }: { onBack: () => void }) {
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
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: pastQuestions, loading } = usePastQuestions(schoolId);
  const { data: sharedFiles, loading: sharedLoading, error: sharedError } = useSharedLibraryFiles();
  const sharedPapers = (sharedFiles ?? []).filter((file) => file.kind === "past_question");

  const [tab, setTab] = useState<Tab>("school");
  const [subject, setSubject] = useState("All subjects");
  const [view, setView] = useState<View>(null);

  const source = pastQuestions ?? [];

  const subjects = useMemo(
    () => ["All subjects", ...[...new Set(source.map((s) => s.subject).filter(Boolean))].sort()],
    [source],
  );

  const filtered = source.filter((s) => subject === "All subjects" || s.subject === subject);

  if (view) {
    return view.mode === "quiz" ? (
      <QuizView onBack={() => setView(null)} />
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
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={
              tab === t.key
                ? "rounded-lg bg-ink-navy px-4 py-2 text-sm font-medium text-parchment"
                : "rounded-lg px-4 py-2 text-sm text-slate transition-colors hover:text-ink-navy"
            }
          >
            {t.label}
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
          {subjects.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>

      {tab === "shared" ? (
        sharedLoading ? (
          <p className="text-sm text-slate">Loading shared past questions…</p>
        ) : sharedError ? (
          <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">Shared library could not be loaded: {sharedError}</p>
        ) : sharedPapers.length === 0 ? (
          <EmptyState icon={FileQuestion} title="No shared past questions yet" body="Past papers uploaded by the SchoolPay platform team will appear here." />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2">
            {sharedPapers.filter((paper) => subject === "All subjects" || !paper.subject || paper.subject === subject).map((paper) => (
              <article key={paper.id} className="surface-card flex flex-col p-5">
                <div className="flex flex-wrap gap-2">
                  {paper.subject && <span className="rounded-full bg-ink-navy px-2.5 py-0.5 text-xs text-parchment">{paper.subject}</span>}
                  {paper.year && <span className="rounded-full bg-parchment px-2.5 py-0.5 text-xs text-slate">{paper.year}</span>}
                </div>
                <h3 className="mt-3 font-display text-lg leading-snug text-ink-navy">{paper.title}</h3>
                <a href={paper.file_url} target="_blank" rel="noopener noreferrer" className="mt-4 w-fit rounded-lg bg-ink-navy px-3.5 py-2 text-sm font-medium text-parchment hover:opacity-90">Open paper</a>
              </article>
            ))}
          </div>
        )
      ) : loading ? (
        <p className="text-sm text-slate">Loading past questions…</p>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={FileQuestion}
          title="No papers match those filters"
          body="Widen your filters, or check the shared library for papers beyond your school."
          action={
            <button
              onClick={() => setSubject("All subjects")}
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
                {s.subject && (
                  <span className="rounded-full bg-ink-navy px-2.5 py-0.5 text-xs text-parchment">
                    {s.subject}
                  </span>
                )}
                {s.level && (
                  <span className="rounded-full bg-parchment px-2.5 py-0.5 text-xs text-slate">
                    {s.level}
                  </span>
                )}
                {s.year && (
                  <span className="rounded-full bg-parchment px-2.5 py-0.5 text-xs text-slate">
                    {s.year}
                  </span>
                )}
              </div>
              <h3 className="mt-3 font-display text-lg leading-snug text-ink-navy">{s.title}</h3>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  onClick={() => setView({ mode: "document", set: s })}
                  className="rounded-lg bg-ink-navy px-3.5 py-2 text-sm font-medium text-parchment hover:opacity-90"
                >
                  Open paper
                </button>
                <button
                  onClick={() => setView({ mode: "quiz", set: s })}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-brass-gold px-3.5 py-2 text-sm font-medium text-ink-navy hover:opacity-90"
                >
                  <PlayCircle className="size-4" /> Start quiz
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
