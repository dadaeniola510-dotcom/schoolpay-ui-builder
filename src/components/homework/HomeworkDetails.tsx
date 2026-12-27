import { BookOpen, FileText, Image as ImageIcon, MessageSquare, PenLine, School } from "lucide-react";

import type { HomeworkRow } from "@/lib/supabase-data";
import { useSignedUrl } from "@/lib/use-signed-url";

export const SOURCE_OPTIONS = [
  { value: "textbook", label: "Textbook", icon: BookOpen, placeholder: "Book title, page and exercise, e.g. New General Maths, page 45, Exercise 3B" },
  { value: "handout", label: "Printed handout", icon: FileText, placeholder: "Name of the handout or sheet, e.g. Algebra worksheet 2" },
  { value: "board", label: "Written in class", icon: PenLine, placeholder: "Where pupils copied it, e.g. Notebook, board work of Tuesday" },
  { value: "attachment", label: "Photo or PDF here", icon: ImageIcon, placeholder: "Optional note about the attached file" },
  { value: "typed", label: "Typed here", icon: MessageSquare, placeholder: "" },
] as const;

export function sourceLabel(h: Pick<HomeworkRow, "source_type" | "source_ref">): string | null {
  const opt = SOURCE_OPTIONS.find((o) => o.value === h.source_type);
  if (!opt) return null;
  return h.source_ref ? `${opt.label}: ${h.source_ref}` : opt.label;
}

/** Read-only block: "given in class", where to find it, the questions and attachments. */
export function HomeworkDetails({ h }: { h: HomeworkRow }) {
  const source = sourceLabel(h);
  const files = h.attachment_urls ?? [];
  if (!h.given_in_class && !source && !h.questions && files.length === 0) return null;
  return (
    <div className="mt-4 space-y-3 rounded-xl border border-hairline bg-white/70 p-4 text-sm">
      <div className="flex flex-wrap gap-2">
        {h.given_in_class ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
            <School className="size-3.5" /> Already given in class
          </span>
        ) : null}
        {source ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
            <BookOpen className="size-3.5" /> {source}
          </span>
        ) : null}
      </div>
      {h.questions ? (
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Questions</p>
          <p className="mt-1 whitespace-pre-wrap leading-relaxed text-ink-navy">{h.questions}</p>
        </div>
      ) : null}
      {files.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {files.map((u, i) => (
            <Attachment key={u} url={u} index={i} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function Attachment({ url, index }: { url: string; index: number }) {
  const signed = useSignedUrl(url);
  const isImg = /\.(png|jpe?g|webp)$/i.test(url.split("?")[0]!);
  return (
    <a href={signed ?? undefined} target="_blank" rel="noopener noreferrer" aria-busy={!signed} className="group overflow-hidden rounded-lg border border-hairline bg-white">
      {isImg && signed ? (
        <img src={signed} alt={`Attachment ${index + 1}`} className="h-24 w-24 object-cover" />
      ) : (
        <span className="flex h-24 w-24 flex-col items-center justify-center gap-1 text-xs text-slate-600"><FileText className="size-6" /> {isImg ? "Photo" : "PDF"} {index + 1}</span>
      )}
    </a>
  );
}
