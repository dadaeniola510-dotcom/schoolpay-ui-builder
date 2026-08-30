import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { Trash2, UploadCloud } from "lucide-react";
import { toast } from "sonner";

import { EmptyState, Mono, Notice, PageHeader, Panel } from "@/components/teacher/Shell";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { assignments, formatDate, initialNotes, type NoteFile } from "@/lib/teacher-mock";

export const Route = createFileRoute("/teacher/notes")({
  head: () => ({
    meta: [
      { title: "Notes — SchoolPay Lite" },
      {
        name: "description",
        content: "Share lesson notes and handouts with pupils through the Student Portal.",
      },
      { property: "og:title", content: "Notes — SchoolPay Lite" },
      {
        property: "og:description",
        content: "Share lesson notes and handouts with pupils through the Student Portal.",
      },
    ],
  }),
  component: NotesPage,
});

function NotesPage() {
  const [notes, setNotes] = useState<NoteFile[]>(initialNotes);
  const [pairId, setPairId] = useState(assignments[0]?.id ?? "");
  const inputRef = useRef<HTMLInputElement>(null);

  function handleFiles(files: FileList | null) {
    const pair = assignments.find((a) => a.id === pairId);
    if (!files || files.length === 0 || !pair) return;
    const added = Array.from(files).map((f, i) => ({
      id: `n${Date.now()}${i}`,
      name: f.name,
      className: pair.className,
      subject: pair.subject,
      size: `${Math.max(1, Math.round(f.size / 1024))} KB`,
      uploadedAt: new Date().toISOString().slice(0, 10),
    }));
    setNotes((prev) => [...added, ...prev]);
    toast.success(added.length > 1 ? `${added.length} notes uploaded` : "Note uploaded", {
      description: `${pair.className} · ${pair.subject} — now visible in the Student Portal.`,
    });
  }

  return (
    <>
      <PageHeader
        title="Notes"
        description="Upload lesson notes and handouts for the classes you teach."
      />

      <Notice tone="gold">
        Uploaded notes appear in the Student Portal for the selected class as soon as they finish
        uploading.
      </Notice>

      <Panel title="Upload notes" className="mt-6">
        <div className="mb-4 max-w-xs">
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

        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFiles(e.dataTransfer.files);
          }}
          className="flex flex-col items-center rounded-xl border border-dashed border-hairline bg-parchment/60 px-6 py-10 text-center transition-colors hover:border-brass/50"
        >
          <UploadCloud className="mb-3 size-6 text-brass" />
          <p className="text-sm text-ink-navy">Drag files here, or choose from your device</p>
          <p className="mt-1 text-xs text-slate-muted">PDF, Word or images up to 10 MB each</p>
          <input
            ref={inputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
          <Button
            onClick={() => inputRef.current?.click()}
            className="mt-5 bg-ink-navy hover:bg-ink-navy-soft"
          >
            Choose files
          </Button>
        </div>
      </Panel>

      <Panel title="Shared notes" hint={`${notes.length} files`} className="mt-6">
        {notes.length === 0 ? (
          <EmptyState
            title="No notes shared yet"
            body="Upload your first set of lesson notes and pupils will find them in their portal."
          />
        ) : (
          <ul className="divide-y divide-hairline">
            {notes.map((n) => (
              <li
                key={n.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 transition-colors hover:bg-parchment/50"
              >
                <div>
                  <p className="text-sm text-ink-navy">{n.name}</p>
                  <p className="mt-1 text-xs text-slate-muted">
                    {n.className} · {n.subject} · <Mono>{n.size}</Mono> · uploaded{" "}
                    <Mono>{formatDate(n.uploadedAt)}</Mono>
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-slate-muted hover:text-destructive"
                  onClick={() => {
                    setNotes((prev) => prev.filter((x) => x.id !== n.id));
                    toast("Note removed", { description: n.name });
                  }}
                >
                  <Trash2 className="size-4" />
                  <span className="ml-2 text-xs">Remove</span>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
