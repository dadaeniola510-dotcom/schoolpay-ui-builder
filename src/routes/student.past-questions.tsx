import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, FileQuestion, Loader2, PlayCircle, X } from "lucide-react";
import { toast } from "sonner";

import { EmptyState, PageHeader } from "@/components/student/StudentShell";
import { NoteViewer } from "@/components/student/NoteViewer";
import { useSharedLibraryFiles } from "@/lib/supabase-data";
import {
  gradePracticeServer,
  listPapersServer,
  practiceOptionsServer,
  startPracticeServer,
  type PaperRow,
  type PracticeFilter,
  type PracticeQuestion,
} from "@/lib/past-papers.server";

export const Route = createFileRoute("/student/past-questions")({
  head: () => ({
    meta: [
      { title: "Past Questions — SchoolPay Lite" },
      { name: "description", content: "Practise real past questions at random, or read full past papers." },
    ],
  }),
  component: PastQuestionsPage,
});

type Review = { id: string; correctIndex: number; selected: number | null; explanation: string | null };

function Quiz({ filter, count, onBack }: { filter: PracticeFilter; count: number; onBack: () => void }) {
  const [qs, setQs] = useState<PracticeQuestion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [result, setResult] = useState<{ score: number; total: number; review: Review[] } | null>(null);
  const [grading, setGrading] = useState(false);

  const load = useCallback(async () => {
    setQs(null);
    setResult(null);
    setI(0);
    const r = await startPracticeServer({ data: { ...filter, count } });
    if (!r.ok) return setError(r.error);
    setQs(r.questions);
    setAnswers(r.questions.map(() => null));
  }, [filter, count]);
  useEffect(() => {
    load();
  }, [load]);

  async function finish() {
    if (!qs) return;
    setGrading(true);
    const r = await gradePracticeServer({ data: { answers: qs.map((q, k) => ({ id: q.id, selected: answers[k] ?? null })) } });
    setGrading(false);
    if (!r.ok) return void toast.error(r.error);
    setResult(r);
  }

  const back = (
    <button onClick={onBack} className="mb-5 inline-flex items-center gap-1.5 text-sm text-slate hover:text-ink-navy">
      <ArrowLeft className="size-4" /> Back
    </button>
  );
  if (error) return <>{back}<p className="text-sm text-slate">{error}</p></>;
  if (!qs) return <>{back}<p className="flex items-center gap-2 text-sm text-slate"><Loader2 className="size-4 animate-spin" /> Picking your questions…</p></>;

  if (result) {
    const pct = Math.round((result.score / Math.max(1, result.total)) * 100);
    return (
      <>
        {back}
        <div className="surface-card p-6 text-center">
          <p className="font-display text-4xl text-ink-navy">{result.score}/{result.total}</p>
          <p className="mt-1 text-sm text-slate">{pct}% · {pct >= 70 ? "Excellent work!" : pct >= 50 ? "Good, keep practising." : "Keep going, revise and try again."}</p>
          <button onClick={load} className="mt-4 rounded-lg bg-ink-navy px-4 py-2 text-sm font-medium text-parchment">Try new random questions</button>
        </div>
        <ul className="mt-5 space-y-3">
          {qs.map((q, k) => {
            const rv = result.review.find((x) => x.id === q.id);
            const right = rv && rv.selected === rv.correctIndex;
            return (
              <li key={q.id} className="surface-card p-4 text-sm">
                <p className="flex items-start gap-2 font-medium text-ink-navy">{right ? <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" /> : <X className="mt-0.5 size-4 shrink-0 text-red-500" />}<span>{k + 1}. {q.text}</span></p>
                <p className="mt-1 text-xs text-slate">{q.paper}</p>
                <ul className="mt-2 space-y-1">
                  {q.options.map((o, oi) => (
                    <li key={oi} className={oi === rv?.correctIndex ? "font-semibold text-emerald-700" : oi === rv?.selected ? "text-red-600" : "text-slate"}>
                      {String.fromCharCode(65 + oi)}. {o}{oi === rv?.correctIndex ? " ✓" : oi === rv?.selected ? " (your answer)" : ""}
                    </li>
                  ))}
                </ul>
                {rv?.explanation ? <p className="mt-2 rounded-lg bg-parchment p-2.5 text-xs">{rv.explanation}</p> : null}
              </li>
            );
          })}
        </ul>
      </>
    );
  }

  const q = qs[i]!;
  const answered = answers.filter((a) => a != null).length;
  return (
    <>
      {back}
      <div className="surface-card p-5 sm:p-6">
        <div className="flex items-center justify-between text-xs text-slate">
          <span>Question {i + 1} of {qs.length}</span>
          <span>{answered} answered</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-parchment"><div className="h-full bg-brass-gold" style={{ width: `${((i + 1) / qs.length) * 100}%` }} /></div>
        <p className="mt-5 font-display text-lg leading-snug text-ink-navy">{q.text}</p>
        <div className="mt-4 space-y-2.5">
          {q.options.map((o, oi) => {
            const on = answers[i] === oi;
            return (
              <button key={oi} onClick={() => setAnswers((a) => a.map((v, k) => (k === i ? oi : v)))} className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left text-sm transition ${on ? "border-brass-gold bg-brass-gold/10" : "border-hairline hover:bg-parchment/50"}`}>
                <span className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs ${on ? "bg-brass-gold text-white" : "bg-parchment"}`}>{String.fromCharCode(65 + oi)}</span>
                <span>{o}</span>
              </button>
            );
          })}
        </div>
        <div className="mt-5 flex items-center justify-between">
          <button disabled={i === 0} onClick={() => setI(i - 1)} className="rounded-lg border border-hairline px-3 py-2 text-sm disabled:opacity-40">Previous</button>
          {i < qs.length - 1 ? (
            <button onClick={() => setI(i + 1)} className="rounded-lg bg-ink-navy px-4 py-2 text-sm font-medium text-parchment">Next</button>
          ) : (
            <button onClick={finish} disabled={grading} className="rounded-lg bg-brass-gold px-4 py-2 text-sm font-medium text-ink-navy">{grading ? "Marking…" : "Finish and see my score"}</button>
          )}
        </div>
      </div>
    </>
  );
}

function PastQuestionsPage() {
  const [tab, setTab] = useState<"practice" | "papers">("practice");
  const [groups, setGroups] = useState<{ examBody: string; subject: string; questions: number }[] | null>(null);
  const [papers, setPapers] = useState<PaperRow[] | null>(null);
  const [subject, setSubject] = useState("");
  const [examBody, setExamBody] = useState("");
  const [count, setCount] = useState(20);
  const [run, setRun] = useState<{ filter: PracticeFilter; count: number } | null>(null);
  const [viewing, setViewing] = useState<{ title: string; url: string } | null>(null);
  const { data: sharedFiles } = useSharedLibraryFiles();
  const legacy = (sharedFiles ?? []).filter((f) => f.kind === "past_question");

  useEffect(() => {
    practiceOptionsServer({ data: {} }).then((r) => setGroups(r.ok ? r.groups : []));
    listPapersServer({ data: {} }).then((r) => setPapers(r.ok ? r.papers : []));
  }, []);

  const subjects = useMemo(() => [...new Set((groups ?? []).map((g) => g.subject))].sort(), [groups]);
  const bodies = useMemo(() => [...new Set((groups ?? []).filter((g) => !subject || g.subject === subject).map((g) => g.examBody))].sort(), [groups, subject]);
  const available = (groups ?? []).filter((g) => (!subject || g.subject === subject) && (!examBody || g.examBody === examBody)).reduce((n, g) => n + g.questions, 0);

  if (run) return <Quiz filter={run.filter} count={run.count} onBack={() => setRun(null)} />;

  return (
    <>
      {viewing && <NoteViewer title={viewing.title} url={viewing.url} onClose={() => setViewing(null)} />}
      <PageHeader title="Past Questions" subtitle="Practise real exam questions picked at random, or read the full papers." />
      <div className="mb-6 flex w-fit gap-1 rounded-xl border border-hairline bg-pure-white p-1">
        {([["practice", "Practise"], ["papers", "Full papers"]] as const).map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} className={tab === k ? "rounded-lg bg-ink-navy px-4 py-2 text-sm font-medium text-parchment" : "rounded-lg px-4 py-2 text-sm text-slate hover:text-ink-navy"}>{label}</button>
        ))}
      </div>

      {tab === "practice" ? (
        groups === null ? (
          <p className="text-sm text-slate">Loading…</p>
        ) : groups.length === 0 ? (
          <EmptyState icon={FileQuestion} title="No practice questions yet" body="Once your school uploads past questions, you can practise them here." />
        ) : (
          <div className="surface-card max-w-xl space-y-4 p-5 sm:p-6">
            <div>
              <label className="text-xs text-slate">Subject</label>
              <select value={subject} onChange={(e) => { setSubject(e.target.value); setExamBody(""); }} className="mt-1.5 h-11 w-full rounded-lg border border-hairline bg-parchment/40 px-3 text-sm">
                <option value="">Any subject</option>
                {subjects.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate">Exam</label>
              <select value={examBody} onChange={(e) => setExamBody(e.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-hairline bg-parchment/40 px-3 text-sm">
                <option value="">All exams</option>
                {bodies.map((b) => <option key={b}>{b}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate">How many questions</label>
              <div className="mt-1.5 flex gap-2">
                {[10, 20, 40].map((n) => (
                  <button key={n} onClick={() => setCount(n)} className={`rounded-lg px-4 py-2 text-sm ${count === n ? "bg-ink-navy text-parchment" : "border border-hairline"}`}>{n}</button>
                ))}
              </div>
            </div>
            <p className="text-xs text-slate">{available} questions available. They are picked at random from different years and papers.</p>
            <button disabled={available === 0} onClick={() => setRun({ filter: { subject: subject || null, examBody: examBody || null, paperId: null }, count })} className="inline-flex items-center gap-1.5 rounded-lg bg-brass-gold px-5 py-2.5 text-sm font-medium text-ink-navy disabled:opacity-50">
              <PlayCircle className="size-4" /> Start practice
            </button>
          </div>
        )
      ) : papers === null ? (
        <p className="text-sm text-slate">Loading…</p>
      ) : papers.length === 0 && legacy.length === 0 ? (
        <EmptyState icon={FileQuestion} title="No papers yet" body="Past papers uploaded by your school will appear here." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {papers.map((p) => (
            <article key={p.id} className="surface-card flex flex-col p-5">
              <div className="flex flex-wrap gap-2">
                <span className="rounded-full bg-ink-navy px-2.5 py-0.5 text-xs text-parchment">{p.examBody}</span>
                <span className="rounded-full bg-parchment px-2.5 py-0.5 text-xs text-slate">{p.year}</span>
              </div>
              <h3 className="mt-3 font-display text-lg text-ink-navy">{p.subject} {p.year}</h3>
              <div className="mt-4 flex flex-wrap gap-2">
                {p.fileUrl ? <button onClick={() => setViewing({ title: p.title, url: p.fileUrl! })} className="rounded-lg bg-ink-navy px-3.5 py-2 text-sm font-medium text-parchment">Read paper</button> : null}
                {p.questionCount > 0 ? <button onClick={() => setRun({ filter: { subject: null, examBody: null, paperId: p.id }, count: Math.min(40, p.questionCount) })} className="rounded-lg bg-brass-gold px-3.5 py-2 text-sm font-medium text-ink-navy">Practise this paper ({p.questionCount})</button> : null}
              </div>
            </article>
          ))}
          {legacy.map((f) => (
            <article key={f.id} className="surface-card flex flex-col p-5">
              <h3 className="font-display text-lg text-ink-navy">{f.title}</h3>
              <button onClick={() => setViewing({ title: f.title, url: f.file_url })} className="mt-4 w-fit rounded-lg bg-ink-navy px-3.5 py-2 text-sm font-medium text-parchment">Read paper</button>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
