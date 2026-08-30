import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState, Mono, Notice, PageHeader, Panel } from "@/components/teacher/Shell";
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
import { assignments, formatDate, initialHomework, type Homework } from "@/lib/teacher-mock";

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
  const [list, setList] = useState<Homework[]>(initialHomework);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [pairId, setPairId] = useState(assignments[0]?.id ?? "");

  function publish() {
    const pair = assignments.find((a) => a.id === pairId);
    if (!title.trim() || !dueDate || !pair) {
      toast.error("Add a title and a due date before publishing.");
      return;
    }
    setList((prev) => [
      {
        id: `h${Date.now()}`,
        title: title.trim(),
        description: description.trim() || "No further instructions.",
        className: pair.className,
        subject: pair.subject,
        dueDate,
        createdAt: new Date().toISOString().slice(0, 10),
      },
      ...prev,
    ]);
    setTitle("");
    setDescription("");
    setDueDate("");
    toast.success("Homework published", {
      description: `${pair.className} · ${pair.subject} — visible to pupils and parents now.`,
    });
  }

  return (
    <>
      <PageHeader
        title="Homework assignments"
        description="Set work for any class and subject you teach."
      />

      <Notice tone="gold">
        Published homework is visible to pupils and their parents immediately — there is no draft
        step.
      </Notice>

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
              <Label className="text-xs text-slate-muted">Class & subject</Label>
              <Select value={pairId} onValueChange={setPairId}>
                <SelectTrigger className="mt-2 bg-parchment/60">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {assignments.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.className} · {a.subject}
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
            <Button onClick={publish} className="bg-ink-navy hover:bg-ink-navy-soft">
              Publish homework
            </Button>
          </div>
        </div>
      </Panel>

      <Panel title="Published assignments" hint={`${list.length} total`} className="mt-6">
        {list.length === 0 ? (
          <EmptyState
            title="No homework set yet"
            body="Create your first assignment above — pupils and parents will see it straight away."
          />
        ) : (
          <ul className="space-y-3">
            {list.map((h) => (
              <li
                key={h.id}
                className="rounded-xl border border-hairline bg-parchment/50 p-5 transition-colors hover:bg-parchment"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-display text-base text-ink-navy">{h.title}</p>
                    <p className="mt-1 text-xs text-slate-muted">
                      {h.className} · {h.subject}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-muted">Due</p>
                    <Mono className="text-sm text-ink-navy">{formatDate(h.dueDate)}</Mono>
                  </div>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-slate-muted">{h.description}</p>
                <p className="mt-3 text-[11px] text-slate-muted">
                  Set on <Mono>{formatDate(h.createdAt)}</Mono>
                </p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
