import { SignedLink } from "@/components/SignedLink";
import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { UploadCloud } from "lucide-react";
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
import { useAuth } from "@/lib/auth-context";
import { useClasses, useNotes, type NoteRow } from "@/lib/supabase-data";
import { formatDate } from "@/lib/dashboard-utils";
import { uploadTeacherNoteServer } from "@/lib/teacher-notes.server";

export const Route = createFileRoute("/teacher/notes")({
  head: () => ({
    meta: [
      { title: "Notes — SchoolPay Lite" },
      {
        name: "description",
        content: "Share lesson notes and handouts with pupils through the Pupil Portal.",
      },
      { property: "og:title", content: "Notes — SchoolPay Lite" },
      {
        property: "og:description",
        content: "Share lesson notes and handouts with pupils through the Pupil Portal.",
      },
    ],
  }),
  component: NotesPage,
});

function NotesPage() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: classes, loading: classesLoading } = useClasses(schoolId);
  const { data: notes, loading: notesLoading } = useNotes(schoolId);
  const [classId, setClassId] = useState("");
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const uploadFiles = async (files: FileList | File[]) => {
    if (!classId) { toast.error("Select a class before uploading notes."); return; }
    const selected = Array.from(files);
    if (!selected.length) return;
    setUploading(true);
    let succeeded = 0;
    try {
      for (const file of selected) {
        if (file.size > 10 * 1024 * 1024) { toast.error(`${file.name} is larger than 10 MB.`); continue; }
        const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
        if (!["pdf", "doc", "docx", "jpg", "jpeg", "png", "webp"].includes(ext)) {
          toast.error(`${file.name}: use PDF, Word or an image file.`); continue;
        }
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result ?? "").split(",")[1] ?? "");
          reader.onerror = () => reject(new Error("Could not read the selected file."));
          reader.readAsDataURL(file);
        });
        const result = await uploadTeacherNoteServer({
          data: { schoolId: schoolId ?? "", classId, fileName: file.name, mimeType: file.type, fileBase64: base64 },
        });
        if (!result.ok) { toast.error(`${file.name}: ${result.error}`); continue; }
        succeeded += 1;
      }
      if (succeeded) {
        toast.success(`${succeeded} note file${succeeded === 1 ? "" : "s"} uploaded.`);
        window.location.reload();
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed. Please try again.");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const classOptions = classes ?? [];
  const noteList = notes ?? [];

  return (
    <>
      <PageHeader
        title="Notes"
        description="Upload lesson notes and handouts for the classes you teach."
      />

      <Notice tone="gold">
        Uploaded notes appear in the Pupil Portal for the selected class as soon as they finish
        uploading.
      </Notice>

      <Panel title="Upload notes" className="mt-6">
        <div className="mb-4 max-w-xs">
          <Label className="text-xs text-slate-muted">Class</Label>
          <Select value={classId} onValueChange={setClassId}>
            <SelectTrigger className="mt-2 bg-parchment/60">
              <SelectValue placeholder="Select class…" />
            </SelectTrigger>
            <SelectContent>
              {classOptions.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (!e.dataTransfer.files?.length || !classId) return;
            void uploadFiles(e.dataTransfer.files);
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
            accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp"
            onChange={(e) => { if (e.target.files?.length) void uploadFiles(e.target.files); }}
          />
          <Button
            onClick={() => inputRef.current?.click()}
            disabled={uploading || classesLoading || !classId}
            className="mt-5 bg-ink-navy hover:bg-ink-navy-soft"
          >
            {uploading ? "Uploading…" : "Choose files"}
          </Button>
        </div>
      </Panel>

      <Panel title="Shared notes" hint={`${noteList.length} files`} className="mt-6">
        {notesLoading ? (
          <p className="py-6 text-sm text-slate-muted">Loading notes…</p>
        ) : noteList.length === 0 ? (
          <EmptyState
            title="No notes shared yet"
            body="Upload your first set of lesson notes and pupils will find them in their portal."
          />
        ) : (
          <ul className="divide-y divide-hairline">
            {noteList.map((n) => (
              <li
                key={n.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 transition-colors hover:bg-parchment/50"
              >
                <div>
                  <p className="text-sm text-ink-navy">{n.title}</p>
                  <p className="mt-1 text-xs text-slate-muted">
                    {n.file_url ? (
                      <SignedLink url={n.file_url} className="text-brass underline">
                        Open
                      </SignedLink>
                    ) : null}
                    {" · uploaded "}
                    <Mono>{formatDate(n.created_at.slice(0, 10))}</Mono>
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
