import { useRef, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Loader2, Paperclip, X } from "lucide-react";

import { Attachment } from "@/components/homework/HomeworkDetails";
import { submitHomeworkServer, type MySubmission } from "@/lib/homework-submissions.server";

async function toBase64(f: File) {
  const buf = new Uint8Array(await f.arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** Pupil side: write the answer or attach photos of the work; shows score and feedback once marked. */
export function SubmitPanel({ homeworkId, mine, onDone }: { homeworkId: string; mine: MySubmission | null; onDone: () => void }) {
  const [editing, setEditing] = useState(!mine);
  const [body, setBody] = useState(mine?.body ?? "");
  const [files, setFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const marked = mine?.score != null || !!mine?.feedback;

  async function send() {
    setSaving(true);
    try {
      const payload = await Promise.all(files.map(async (f) => ({ name: f.name, mimeType: f.type, base64: await toBase64(f) })));
      const r = await submitHomeworkServer({ data: { homeworkId, body, files: payload } });
      if (!r.ok) return void toast.error(r.error);
      toast.success("Answer sent to your teacher");
      setFiles([]);
      setEditing(false);
      onDone();
    } catch {
      toast.error("Could not send. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  if (mine && !editing) {
    return (
      <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-sm">
        <p className="flex items-center gap-1.5 font-medium text-emerald-800">
          <CheckCircle2 className="size-4" /> Submitted {new Date(mine.submittedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
          {mine.score != null ? <span className="ml-auto rounded-full bg-white px-2.5 py-0.5 text-xs">Score: {mine.score}</span> : null}
        </p>
        {mine.body ? <p className="mt-2 whitespace-pre-wrap text-ink-navy">{mine.body}</p> : null}
        {mine.fileUrls.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-2">{mine.fileUrls.map((u, i) => <Attachment key={u} url={u} index={i} />)}</div>
        ) : null}
        {mine.feedback ? <p className="mt-2 rounded-lg bg-white p-2.5 text-xs text-slate-700"><strong>Teacher:</strong> {mine.feedback}</p> : null}
        {!marked ? (
          <button type="button" onClick={() => setEditing(true)} className="mt-2 text-xs font-medium text-emerald-800 underline">Change my answer</button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="mt-4 rounded-xl border border-hairline bg-white p-4">
      <p className="text-sm font-medium text-ink-navy">Your answer</p>
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={4}
        placeholder="Type your answer here, or attach a photo of your work below."
        className="mt-2 w-full rounded-lg border border-hairline bg-parchment/40 p-3 text-sm outline-none focus:border-brass-gold"
      />
      <input ref={input} type="file" accept="image/*,application/pdf" multiple className="hidden" onChange={(e) => setFiles((cur) => [...cur, ...Array.from(e.target.files ?? [])].slice(0, 3))} />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => input.current?.click()} disabled={files.length >= 3} className="inline-flex items-center gap-1.5 rounded-lg border border-hairline px-3 py-2 text-xs text-ink-navy disabled:opacity-50">
          <Paperclip className="size-3.5" /> Attach photo or PDF
        </button>
        {files.map((f) => (
          <span key={f.name + f.size} className="inline-flex items-center gap-1 rounded-lg bg-parchment px-2.5 py-1 text-xs">
            <span className="max-w-32 truncate">{f.name}</span>
            <button type="button" aria-label="Remove" onClick={() => setFiles((c) => c.filter((x) => x !== f))}><X className="size-3" /></button>
          </span>
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={send} disabled={saving} className="inline-flex items-center gap-1.5 rounded-lg bg-ink-navy px-4 py-2 text-sm font-medium text-parchment disabled:opacity-60">
          {saving ? <Loader2 className="size-4 animate-spin" /> : null} {mine ? "Update answer" : "Submit answer"}
        </button>
        {mine ? <button type="button" onClick={() => setEditing(false)} className="rounded-lg border border-hairline px-4 py-2 text-sm">Cancel</button> : null}
      </div>
    </div>
  );
}
