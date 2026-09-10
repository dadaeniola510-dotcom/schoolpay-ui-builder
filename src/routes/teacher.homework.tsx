import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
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

function HomeworkPage() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: classes } = useClasses(schoolId);
  const { data: homework, loading } = useHomework(schoolId);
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
      toast.error("Add a title and a due date before publishing.");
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
    const { error } = await sb.from("homework").insert({
      school_id: schoolId,
      class_id: classId,
      subject_id: subjectId || null,
      title: title.trim(),
      body: description.trim() || null,
      due_on: dueDate,
      created_by: session.userId,
      published: publishNow,
    });
    if (error) {
      toast.error(error.message);
      return;
    }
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
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="hw-title" className="text-xs text-slate-muted">
                Title
              </Label>
              <Input
                id="hw-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Long division practice"
                className="mt-2 bg-parchment/60"
              />
            </div>
            <div>
              <Label className="text-xs text-slate-muted">Class</Label>
              <Select value={classId} onValueChange={setClassId}>
                <SelectTrigger className="mt-2 bg-parchment/60">
                  <SelectValue placeholder="Select class…" />
                </SelectTrigger>
                <SelectContent>
                  {classList.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label htmlFor="hw-desc" className="text-xs text-slate-muted">
              Instructions
            </Label>
            <Textarea
              id="hw-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What should the pupils do, and what should they bring to class?"
              className="mt-2 min-h-24 bg-parchment/60"
            />
          </div>
          {assignedSubjects.length > 0 ? (
            <div>
              <Label className="text-xs text-slate-muted">Subject</Label>
              <Select value={subjectId} onValueChange={setSubjectId}>
                <SelectTrigger className="mt-2 bg-parchment/60">
                  <SelectValue placeholder="Select subject…" />
                </SelectTrigger>
                <SelectContent>
                  {assignedSubjects.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}{s.code ? ` (${s.code})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <Label htmlFor="hw-due" className="text-xs text-slate-muted">
                Due date
              </Label>
              <Input
                id="hw-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="mt-2 w-[180px] bg-parchment/60"
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label className="text-xs text-slate-muted">Visibility</Label>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setPublishNow(true)}
                  className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${publishNow ? "bg-ink-navy text-parchment" : "bg-parchment/60 text-slate-muted"}`}
                >
                  Publish now
                </button>
                <button
                  type="button"
                  onClick={() => setPublishNow(false)}
                  className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${!publishNow ? "bg-ink-navy text-parchment" : "bg-parchment/60 text-slate-muted"}`}
                >
                  Save as draft
                </button>
              </div>
            </div>
            <Button onClick={publish} className="bg-ink-navy hover:bg-ink-navy-soft">
              {publishNow ? "Publish homework" : "Save draft"}
            </Button>
          </div>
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
