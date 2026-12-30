import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, FileText, Loader2, Paperclip, Trash2, TriangleAlert } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { parseQuestions, type ParsedQuestion } from "@/lib/question-parser";
import {
  checkPaperServer,
  createPaperServer,
  deletePaperServer,
  listPapersServer,
  type PaperRow,
} from "@/lib/past-papers.server";
import { EXAM_BODIES } from "@/lib/past-papers-constants";

async function toBase64(f: File) {
  const buf = new Uint8Array(await f.arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** Upload and manage past papers. Used by the principal (their school) and the platform admin (all schools). */
export function PaperManager({ scope }: { scope: "school" | "platform" }) {
  const [papers, setPapers] = useState<PaperRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [canManage, setCanManage] = useState(false);

  const [examBody, setExamBody] = useState<string>("WAEC");
  const [subject, setSubject] = useState("");
  const [year, setYear] = useState("");
  const [pasted, setPasted] = useState("");
  const [drafts, setDrafts] = useState<ParsedQuestion[] | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [exists, setExists] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const r = await listPapersServer({ data: {} });
    if (r.ok) {
      setPapers(r.papers.filter((p) => (scope === "platform" ? p.scope === "platform" : true)));
      setCanManage(r.canManage);
    }
    setLoading(false);
  }, [scope]);
  useEffect(() => {
    load();
  }, [load]);

  // Live duplicate check: "WAEC Mathematics 1999 is already uploaded"
  useEffect(() => {
    setExists(null);
    const y = Number(year);
    if (!subject.trim() || !Number.isInteger(y) || y < 1960) return;
    const t = setTimeout(async () => {
      const r = await checkPaperServer({ data: { examBody, subject, year: y } });
      if (r.ok && r.exists) setExists(`${examBody} ${subject.trim()} ${y} is already uploaded on ${r.where}. You can't upload it again.`);
    }, 450);
    return () => clearTimeout(t);
  }, [examBody, subject, year]);

  const subjectHints = useMemo(() => [...new Set(papers.map((p) => p.subject))].sort(), [papers]);
  const missing = drafts?.filter((q) => q.correctIndex < 0).length ?? 0;

  function split() {
    const found = parseQuestions(pasted).filter((q) => q.type === "mcq");
    if (found.length === 0) return toast.error("No questions found. Number each question (1. 2. 3.) and start options with A. B. C. D.");
    setDrafts(found);
    toast.success(`Found ${found.length} question${found.length === 1 ? "" : "s"}.`);
  }

  async function save() {
    const y = Number(year);
    if (!subject.trim() || !Number.isInteger(y)) return toast.error("Enter the subject and the year.");
    if (missing > 0) return toast.error(`${missing} question${missing === 1 ? " has" : "s have"} no answer marked yet.`);
    setSaving(true);
    try {
      const r = await createPaperServer({
        data: {
          examBody,
          subject,
          year: y,
          questions: (drafts ?? []).map((q) => ({ text: q.text, options: q.options, correctIndex: q.correctIndex, explanation: q.explanation })),
          file: file ? { name: file.name, mimeType: file.type, base64: await toBase64(file) } : null,
        },
      });
      if (!r.ok) return void toast.error(r.error);
      toast.success(`${examBody} ${subject} ${y} uploaded`, { description: r.added ? `${r.added} questions added to the practice bank.` : "Paper file saved." });
      setSubject("");
      setYear("");
      setPasted("");
      setDrafts(null);
      setFile(null);
      load();
    } catch {
      toast.error("Upload failed. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(p: PaperRow) {
    if (!confirm(`Delete ${p.title}? Its questions are removed from the practice bank.`)) return;
    const r = await deletePaperServer({ data: { id: p.id } });
    if (!r.ok) return toast.error(r.error);
    toast.success("Paper deleted");
    load();
  }

  return (
    <div>
      <PageHeader
        title="Past Questions"
        description={
          scope === "platform"
            ? "Papers uploaded here are available to every school. Each exam body, subject and year can only be uploaded once."
            : "Upload past papers for your pupils to read and practise. Each exam body, subject and year can only be uploaded once."
        }
      />

      {canManage && (
        <div className="mb-6">
          <SectionCard title="Upload a past paper" description="Name it first, so everyone can see what has already been uploaded.">
            <div className="grid gap-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="text-sm font-medium">Exam</label>
                  <select value={examBody} onChange={(e) => setExamBody(e.target.value)} className="mt-1.5 h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                    {EXAM_BODIES.map((b) => <option key={b}>{b}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-sm font-medium">Subject</label>
                  <Input className="mt-1.5" list="paper-subjects" placeholder="e.g. Mathematics" value={subject} onChange={(e) => setSubject(e.target.value)} />
                  <datalist id="paper-subjects">{subjectHints.map((s) => <option key={s} value={s} />)}</datalist>
                </div>
                <div>
                  <label className="text-sm font-medium">Year</label>
                  <Input className="mt-1.5" inputMode="numeric" placeholder="e.g. 1999" value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, "").slice(0, 4))} />
                </div>
              </div>

              {exists ? (
                <p role="alert" className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-800"><TriangleAlert className="mt-0.5 size-4 shrink-0" /> {exists}</p>
              ) : subject.trim() && year.length === 4 ? (
                <p className="flex items-center gap-2 text-sm text-emerald-700"><CheckCircle2 className="size-4" /> {examBody} {subject.trim()} {year} has not been uploaded yet.</p>
              ) : null}

              <div>
                <label className="text-sm font-medium">Questions <span className="font-normal text-muted-foreground">(optional, lets pupils practise at random)</span></label>
                {!drafts ? (
                  <>
                    <Textarea className="mt-1.5" rows={7} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder={"Paste the questions here:\n1. What is 2 + 2?\nA. 3  B. 4  C. 5  D. 6\nAnswer: B"} />
                    <Button type="button" variant="outline" size="sm" className="mt-2" onClick={split} disabled={!pasted.trim()}>Check the questions</Button>
                  </>
                ) : (
                  <div className="mt-1.5 rounded-lg border border-hairline p-3">
                    <p className="text-sm"><strong>{drafts.length}</strong> questions ready{missing > 0 ? <span className="text-amber-700"> · {missing} need an answer</span> : <span className="text-emerald-700"> · all answers marked</span>}</p>
                    <ul className="mt-2 max-h-72 space-y-2 overflow-y-auto">
                      {drafts.map((q, i) => (
                        <li key={i} className="rounded-md bg-secondary/40 p-2.5 text-xs">
                          <p className="font-medium">{i + 1}. {q.text}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
                            {q.options.map((o, oi) => <span key={oi} className={oi === q.correctIndex ? "font-semibold text-emerald-700" : ""}>{String.fromCharCode(65 + oi)}. {o}</span>)}
                          </div>
                          {q.correctIndex < 0 && (
                            <select className="mt-1.5 rounded border border-input bg-background px-2 py-1" value={-1} onChange={(e) => setDrafts((d) => d!.map((x, xi) => (xi === i ? { ...x, correctIndex: Number(e.target.value) } : x)))}>
                              <option value={-1}>Choose the correct answer…</option>
                              {q.options.map((_, oi) => <option key={oi} value={oi}>{String.fromCharCode(65 + oi)}</option>)}
                            </select>
                          )}
                        </li>
                      ))}
                    </ul>
                    <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={() => setDrafts(null)}>Edit the text again</Button>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input ref={fileInput} type="file" accept="application/pdf,image/*" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                <Button type="button" variant="outline" size="sm" onClick={() => fileInput.current?.click()}><Paperclip className="mr-1.5 size-4" /> {file ? "Change file" : "Attach the paper (PDF)"}</Button>
                {file ? <span className="text-xs text-muted-foreground">{file.name}</span> : <span className="text-xs text-muted-foreground">Optional, pupils can read it in the app. Up to 15 MB.</span>}
              </div>

              <div>
                <Button onClick={save} disabled={saving || !!exists}>{saving ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null} Upload paper</Button>
              </div>
            </div>
          </SectionCard>
        </div>
      )}

      <SectionCard title="Already uploaded" description={scope === "school" ? "Your papers and the platform's. Check here before uploading." : "Platform papers."}>
        {loading ? (
          <p className="py-6 text-sm text-muted-foreground">Loading…</p>
        ) : papers.length === 0 ? (
          <EmptyState icon={FileText} title="No papers yet" description="Uploaded papers will be listed here." />
        ) : (
          <ul className="divide-y divide-hairline">
            {papers.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{p.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {p.questionCount} questions{p.fileUrl ? " · PDF attached" : ""} · {p.scope === "platform" ? "Platform" : "Your school"}
                  </p>
                </div>
                {canManage && (scope === "platform" ? p.scope === "platform" : p.scope === "school") ? (
                  <Button variant="ghost" size="icon" className="size-8 text-muted-foreground hover:text-destructive" aria-label={`Delete ${p.title}`} onClick={() => remove(p)}>
                    <Trash2 className="size-4" />
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  );
}
