import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useRef, useState } from "react";
import { Loader2, Paperclip, X } from "lucide-react";
import { toast } from "sonner";

import { EmptyState, Mono, PageHeader, Panel } from "@/components/teacher/Shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/lib/auth-context";
import { useClasses, useHomework, useSubjects, useTeacherFlags } from "@/lib/supabase-data";
import { getSupabase } from "@/lib/supabase";
import { formatDate } from "@/lib/dashboard-utils";
import { uploadHomeworkFileServer } from "@/lib/teacher-notes.server";
import { gradeSubmissionServer, listSubmissionsServer, type StaffSubmission } from "@/lib/homework-submissions.server";
import { Attachment } from "@/components/homework/HomeworkDetails";
import { HomeworkDetails, SOURCE_OPTIONS } from "@/components/homework/HomeworkDetails";

export const Route = createFileRoute("/teacher/homework")({
  head: () => ({
    meta: [
      { title: "Homework Assignments — SchoolPay Lite" },
      {
        name: "description",
        content: "Set homework with a due date; pupils and parents see it as soon as you publish.",
      },
      { property: "og:title", content: "Homework Assignments — SchoolPay Lite" },
      {
        property: "og:description",
        content: "Set homework with a due date; pupils and parents see it as soon as you publish.",
      },
    ],
  }),
  component: HomeworkPage,
});

function SubmissionsPanel({ schoolId, homeworkId }: { schoolId: string; homeworkId: string }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<StaffSubmission[] | null>(null);
  const [classSize, setClassSize] = useState(0);
  const [edits, setEdits] = useState<Record<string, { score: string; feedback: string }>>({});
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await listSubmissionsServer({ data: { schoolId, homeworkId } });
    if (!r.ok) return setError(r.error);
    setError(null);
    setItems(r.items);
    setClassSize(r.classSize);
  }, [schoolId, homeworkId]);

  async function save(s: StaffSubmission) {
    const e = edits[s.id] ?? { score: s.score != null ? String(s.score) : "", feedback: s.feedback ?? "" };
    const r = await gradeSubmissionServer({ data: { schoolId, submissionId: s.id, score: e.score === "" ? null : Number(e.score), feedback: e.feedback } });
    if (!r.ok) return toast.error(r.error);
    toast.success("Saved");
    load();
  }

  return (
    <div className="mt-4 border-t border-hairline pt-3">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (!items) load();
        }}
        className="text-xs font-medium text-ink-navy underline"
      >
        {open ? "Hide answers" : "View pupils' answers"}{items ? ` (${items.length} of ${classSize})` : ""}
      </button>
      {open ? (
        error ? (
          <p className="mt-2 text-xs text-red-600">{error}</p>
        ) : !items ? (
          <p className="mt-2 text-xs text-slate-muted">Loading…</p>
        ) : items.length === 0 ? (
          <p className="mt-2 text-xs text-slate-muted">No pupil has submitted yet.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {items.map((s) => {
              const e = edits[s.id] ?? { score: s.score != null ? String(s.score) : "", feedback: s.feedback ?? "" };
              return (
                <li key={s.id} className="rounded-lg border border-hairline bg-white p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-ink-navy">{s.pupilName}</p>
                    <span className="text-[11px] text-slate-muted">{new Date(s.submittedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
                  </div>
                  {s.body ? <p className="mt-2 whitespace-pre-wrap text-sm">{s.body}</p> : null}
                  {s.fileUrls.length > 0 ? <div className="mt-2 flex flex-wrap gap-2">{s.fileUrls.map((u, i) => <Attachment key={u} url={u} index={i} />)}</div> : null}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Input type="number" min={0} placeholder="Score" value={e.score} onChange={(ev) => setEdits((p) => ({ ...p, [s.id]: { ...e, score: ev.target.value } }))} className="h-9 w-24" />
                    <Input placeholder="Feedback for the pupil" value={e.feedback} onChange={(ev) => setEdits((p) => ({ ...p, [s.id]: { ...e, feedback: ev.target.value } }))} className="h-9 min-w-40 flex-1" />
                    <Button size="sm" onClick={() => save(s)}>Save</Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )
      ) : null}
    </div>
  );
}

function HomeworkPage() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: classes } = useClasses(schoolId);
  const { data: homework, loading, reload: reloadHomework } = useHomework(schoolId);
  const { data: allSubjects } = useSubjects(schoolId);
  const flags = useTeacherFlags(schoolId, session?.userId ?? null);

  // Only show subjects this teacher is assigned to
  const assignedSubjects = (allSubjects ?? []).filter((s) =>
    flags.assignedSubjectIds.includes(s.id),
  );
  const [subjectId, setSubjectId] = useState("");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [classId, setClassId] = useState("");
  const [publishNow, setPublishNow] = useState(true);
  const [givenInClass, setGivenInClass] = useState(false);
  const [sourceType, setSourceType] = useState<string>("");
  const [sourceRef, setSourceRef] = useState("");
  const [questions, setQuestions] = useState("");
  const [files, setFiles] = useState<{ name: string; url: string }[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const sourceOpt = SOURCE_OPTIONS.find((o) => o.value === sourceType);

  async function addFiles(list: FileList | null) {
    if (!list || !schoolId) return;
    const picked = Array.from(list);
    if (files.length + picked.length > 4) {
      toast.error("You can attach up to 4 files.");
      return;
    }
    setUploading(true);
    for (const f of picked) {
      if (f.size > 5 * 1024 * 1024) {
        toast.error(`${f.name} is over 5 MB.`);
        continue;
      }
      const buf = new Uint8Array(await f.arrayBuffer());
      let bin = "";
      for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      const res = await uploadHomeworkFileServer({ data: { schoolId, fileName: f.name, mimeType: f.type, fileBase64: btoa(bin) } });
      if (res.ok) setFiles((cur) => [...cur, { name: f.name, url: res.url }]);
      else toast.error(res.error);
    }
    setUploading(false);
    if (fileInput.current) fileInput.current.value = "";
  }

  // Scope to assigned class only (or all classes if no class assigned but has subjects)
  const allClasses = classes ?? [];
  const classList = flags.assignedClassId
    ? allClasses.filter((c) => c.id === flags.assignedClassId)
    : allClasses;
  // Filter homework to only show items for the teacher's assigned class and subjects
  const homeworkList = (homework ?? []).filter((h) => {
    // Show homework for the teacher's assigned class
    if (flags.assignedClassId && h.class_id === flags.assignedClassId) return true;
    // Show homework for the teacher's assigned subjects
    if (h.subject_id && flags.assignedSubjectIds.includes(h.subject_id)) return true;
    // If no class/subjects assigned, show nothing
    return false;
  });

  async function togglePublished(homeworkId: string, current: boolean) {
    const sb = getSupabase();
    if (!sb || !schoolId) return;
    const { error } = await sb
      .from("homework")
      .update({ published: !current })
      .eq("id", homeworkId);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(!current ? "Homework published" : "Moved to draft", {
      description: !current
        ? "Now visible to pupils and parents."
        : "No longer visible to pupils and parents.",
    });
  }

  async function publish() {
    const cls = classList.find((c) => c.id === classId);
    if (!title.trim() || !dueDate || !cls) {
      toast.error("Add a title, choose the class and set a due date.");
      return;
    }
    if (!questions.trim() && files.length === 0 && !sourceRef.trim() && !description.trim()) {
      toast.error("Tell pupils what the work is: type the questions, say where to find them, or attach a photo.");
      return;
    }
    if (assignedSubjects.length > 0 && !subjectId) {
      toast.error("Select a subject for this homework.");
      return;
    }
    const sb = getSupabase();
    if (!sb || !schoolId || !session?.userId) {
      toast.error("Database not configured.");
      return;
    }
    setSaving(true);
    const { error } = await sb.from("homework").insert({
      school_id: schoolId,
      class_id: classId,
      subject_id: subjectId || null,
      title: title.trim(),
      body: description.trim() || null,
      due_on: dueDate,
      created_by: session.userId,
      published: publishNow,
      source_type: sourceType || null,
      source_ref: sourceRef.trim() || null,
      questions: questions.trim() || null,
      given_in_class: givenInClass,
      attachment_urls: files.map((f) => f.url),
    });
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setQuestions("");
    setSourceType("");
    setSourceRef("");
    setGivenInClass(false);
    setFiles([]);
    reloadHomework();
    setTitle("");
    setDescription("");
    setDueDate("");
    setSubjectId("");
    if (publishNow) {
      toast.success("Homework published", {
        description: `${cls.name} — visible to pupils and parents now.`,
      });
    } else {
      toast.success("Draft saved", {
        description: `${cls.name} — not visible to pupils until you publish it.`,
      });
    }
  }

  return (
    <>
      <PageHeader
        title="Homework assignments"
        description="Set work for any class you teach."
      />

      <Panel title="New assignment" className="mt-6">
        <div className="grid gap-6">
          {/* 1. Basics */}
          <section className="grid gap-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-muted">1 · The basics</h3>
            <div>
              <Label htmlFor="hw-title" className="text-xs text-slate-muted">Title</Label>
              <Input id="hw-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Quadratic equations, Exercise 3B" className="mt-2 bg-parchment/60" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label className="text-xs text-slate-muted">Class</Label>
                <Select value={classId} onValueChange={setClassId}>
                  <SelectTrigger className="mt-2 bg-parchment/60"><SelectValue placeholder="Select class…" /></SelectTrigger>
                  <SelectContent>
                    {classList.map((c) => (<SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>))}
                  </SelectContent>
                </Select>
              </div>
              {assignedSubjects.length > 0 ? (
                <div>
                  <Label className="text-xs text-slate-muted">Subject</Label>
                  <Select value={subjectId} onValueChange={setSubjectId}>
                    <SelectTrigger className="mt-2 bg-parchment/60"><SelectValue placeholder="Select subject…" /></SelectTrigger>
                    <SelectContent>
                      {assignedSubjects.map((s) => (<SelectItem key={s.id} value={s.id}>{s.name}{s.code ? ` (${s.code})` : ""}</SelectItem>))}
                    </SelectContent>
                  </Select>
                </div>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => setGivenInClass((v) => !v)}
              className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${givenInClass ? "border-ink-navy bg-ink-navy/5" : "border-hairline bg-parchment/40"}`}
            >
              <span className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded border text-[11px] ${givenInClass ? "border-ink-navy bg-ink-navy text-parchment" : "border-slate-300 bg-white"}`}>{givenInClass ? "✓" : ""}</span>
              <span>
                <span className="block text-sm font-medium text-ink-navy">I already gave this assignment in class</span>
                <span className="block text-xs text-slate-muted">Pupils and parents will see "Already given in class", so this is a record and a reminder.</span>
              </span>
            </button>
          </section>

          {/* 2. Where is the work */}
          <section className="grid gap-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-muted">2 · Where will pupils find the work?</h3>
            <div className="flex flex-wrap gap-2">
              {SOURCE_OPTIONS.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  onClick={() => setSourceType(sourceType === o.value ? "" : o.value)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition ${sourceType === o.value ? "border-ink-navy bg-ink-navy text-parchment" : "border-hairline bg-parchment/50 text-ink-navy"}`}
                >
                  <o.icon className="size-3.5" /> {o.label}
                </button>
              ))}
            </div>
            {sourceOpt && sourceOpt.placeholder ? (
              <Input value={sourceRef} onChange={(e) => setSourceRef(e.target.value)} placeholder={sourceOpt.placeholder} className="bg-parchment/60" />
            ) : null}
          </section>

          {/* 3. The questions */}
          <section className="grid gap-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-muted">3 · The questions</h3>
            <Textarea
              value={questions}
              onChange={(e) => setQuestions(e.target.value)}
              placeholder={"Type the full assignment here, e.g.\n1. Solve x² − 5x + 6 = 0\n2. Find the roots of 2x² + 3x − 2 = 0"}
              className="min-h-40 bg-parchment/60"
            />
            <div>
              <input ref={fileInput} type="file" accept="image/*,application/pdf" multiple className="hidden" onChange={(e) => addFiles(e.target.files)} />
              <Button type="button" variant="outline" size="sm" disabled={uploading || files.length >= 4} onClick={() => fileInput.current?.click()}>
                {uploading ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : <Paperclip className="mr-1.5 size-4" />}
                {uploading ? "Uploading…" : "Attach photo or PDF"}
              </Button>
              <span className="ml-2 text-xs text-slate-muted">Photo of the textbook page or board, up to 4 files, 5 MB each.</span>
              {files.length > 0 ? (
                <ul className="mt-2 flex flex-wrap gap-2">
                  {files.map((f) => (
                    <li key={f.url} className="inline-flex items-center gap-1.5 rounded-lg bg-parchment px-2.5 py-1 text-xs text-ink-navy">
                      <span className="max-w-40 truncate">{f.name}</span>
                      <button type="button" aria-label="Remove file" onClick={() => setFiles((cur) => cur.filter((x) => x.url !== f.url))}><X className="size-3.5" /></button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </section>

          {/* 4. Extra instructions + due + visibility */}
          <section className="grid gap-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-muted">4 · Extra instructions and deadline</h3>
            <div>
              <Label htmlFor="hw-desc" className="text-xs text-slate-muted">Instructions <span className="text-slate-muted/70">(optional)</span></Label>
              <Textarea id="hw-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. Show all working. Submit in your assignment notebook." className="mt-2 min-h-20 bg-parchment/60" />
            </div>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <Label htmlFor="hw-due" className="text-xs text-slate-muted">Due date</Label>
                <Input id="hw-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="mt-2 w-[180px] bg-parchment/60" />
              </div>
              <div className="flex flex-col gap-2">
                <Label className="text-xs text-slate-muted">Visibility</Label>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setPublishNow(true)} className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${publishNow ? "bg-ink-navy text-parchment" : "bg-parchment/60 text-slate-muted"}`}>Publish now</button>
                  <button type="button" onClick={() => setPublishNow(false)} className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${!publishNow ? "bg-ink-navy text-parchment" : "bg-parchment/60 text-slate-muted"}`}>Save as draft</button>
                </div>
              </div>
            </div>
            <Button onClick={publish} disabled={saving || uploading} className="w-full bg-ink-navy hover:bg-ink-navy-soft sm:w-auto sm:self-end">
              {saving ? "Saving…" : publishNow ? "Publish homework" : "Save draft"}
            </Button>
          </section>
        </div>
      </Panel>

      <Panel title="Published assignments" hint={`${homeworkList.length} total`} className="mt-6">
        {loading ? (
          <p className="py-6 text-sm text-slate-muted">Loading assignments…</p>
        ) : homeworkList.length === 0 ? (
          <EmptyState
            title="No homework set yet"
            body="Create your first assignment above — pupils and parents will see it straight away."
          />
        ) : (
          <ul className="space-y-3">
            {homeworkList.map((h) => (
              <li
                key={h.id}
                className="rounded-xl border border-hairline bg-parchment/50 p-5 transition-colors hover:bg-parchment"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-display text-base text-ink-navy">{h.title}</p>
                    <p className="mt-1 text-xs text-slate-muted">
                      {classList.find((c) => c.id === h.class_id)?.name ?? "—"}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-muted">Due</p>
                    <Mono className="text-sm text-ink-navy">
                      {h.due_on ? formatDate(h.due_on) : "—"}
                    </Mono>
                  </div>
                </div>
                {h.body ? (
                  <p className="mt-3 text-sm leading-relaxed text-slate-muted">{h.body}</p>
                ) : null}
                <HomeworkDetails h={h} />
                {schoolId ? <SubmissionsPanel schoolId={schoolId} homeworkId={h.id} /> : null}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-[11px] text-slate-muted">
                    Set on <Mono>{formatDate(h.created_at.slice(0, 10))}</Mono>
                  </p>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${h.published ? "bg-deep-emerald/10 text-deep-emerald" : "bg-slate/10 text-slate-muted"}`}
                    >
                      {h.published ? "Published" : "Draft"}
                    </span>
                    <button
                      type="button"
                      onClick={() => togglePublished(h.id, h.published)}
                      className={`rounded-lg px-3 py-1 text-xs font-medium transition-colors ${h.published ? "bg-parchment/60 text-slate-muted hover:bg-parchment" : "bg-ink-navy text-parchment hover:bg-ink-navy-soft"}`}
                    >
                      {h.published ? "Unpublish" : "Publish"}
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
