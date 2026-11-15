import { createFileRoute } from "@tanstack/react-router";
import { BookOpen, Download, Search } from "lucide-react";
import { useMemo, useState } from "react";

import { EmptyState, PageHeader } from "@/components/student/StudentShell";
import { useAuth } from "@/lib/auth-context";
import { useNotes, useSubjects, useSharedLibraryFiles, type NoteRow } from "@/lib/supabase-data";

export const Route = createFileRoute("/student/notes")({
  head: () => ({
    meta: [
      { title: "Notes — SchoolPay Lite" },
      {
        name: "description",
        content: "Class notes uploaded by your teachers, plus a curated shared library.",
      },
      { property: "og:title", content: "Notes — SchoolPay Lite" },
      {
        property: "og:description",
        content: "Class notes uploaded by your teachers, plus a curated shared library.",
      },
    ],
  }),
  component: NotesPage,
});

type Tab = "school" | "shared";

const NOTE_TABS: ReadonlyArray<readonly [Tab, string]> = [
  ["school", "My School's Notes"],
  ["shared", "Shared Library"],
];

function NoteCard({ note, subjectName }: { note: NoteRow; subjectName: string | null }) {
  return (
    <article className="surface-card flex flex-col p-5">
      {subjectName && (
        <span className="w-fit rounded-full bg-parchment px-2.5 py-0.5 text-xs text-slate">
          {subjectName}
        </span>
      )}
      <h3 className="mt-3 font-display text-lg leading-snug text-ink-navy">{note.title}</h3>
      {note.body && <p className="mt-1 text-sm text-slate">{note.body}</p>}
      <p className="mt-3 font-mono text-xs text-slate">
        {new Date(note.created_at).toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })}
      </p>
      <div className="mt-4 flex gap-2">
        {note.file_url && (
          <a
            href={note.file_url}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg bg-ink-navy px-3.5 py-2 text-sm font-medium text-parchment transition-opacity hover:opacity-90"
          >
            Read notes
          </a>
        )}
        {note.file_url && (
          <a
            href={note.file_url}
            download
            className="inline-flex items-center gap-1.5 rounded-lg border border-hairline px-3.5 py-2 text-sm text-ink-navy transition-colors hover:bg-parchment"
          >
            <Download className="size-3.5" /> Download
          </a>
        )}
      </div>
    </article>
  );
}

function NotesPage() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: notes, loading } = useNotes(schoolId);
  const { data: subjects } = useSubjects(schoolId);
  const { data: sharedFiles, loading: sharedLoading, error: sharedError } = useSharedLibraryFiles();
  const sharedNotes = (sharedFiles ?? []).filter((file) => file.kind === "note");

  const [tab, setTab] = useState<Tab>("school");
  const [query, setQuery] = useState("");

  const subjectMap = useMemo(() => {
    const m = new Map<string, string>();
    (subjects ?? []).forEach((s) => m.set(s.id, s.name));
    return m;
  }, [subjects]);

  const source = notes ?? [];

  const filtered = useMemo(
    () =>
      source.filter(
        (n) =>
          tab === "school" &&
          (n.title.toLowerCase().includes(query.toLowerCase()) ||
            (subjectMap.get(n.subject_id ?? "") ?? "")
              .toLowerCase()
              .includes(query.toLowerCase())),
      ),
    [source, subjectMap, query, tab],
  );

  return (
    <>
      <PageHeader
        title="Notes"
        subtitle="Read along with what your teachers taught, or go wider with the shared library."
      />

      <div className="mb-6 flex w-fit gap-1 rounded-xl border border-hairline bg-pure-white p-1">
        {NOTE_TABS.map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={
              tab === key
                ? "rounded-lg bg-ink-navy px-4 py-2 text-sm font-medium text-parchment"
                : "rounded-lg px-4 py-2 text-sm text-slate transition-colors hover:text-ink-navy"
            }
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mb-6 flex flex-wrap gap-3">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search notes by title or subject"
            aria-label="Search notes"
            className="w-full rounded-xl border border-hairline bg-pure-white py-2.5 pr-3 pl-9 text-sm text-ink-navy outline-none placeholder:text-slate focus:border-brass-gold"
          />
        </div>
      </div>

      {tab === "school" ? (
        loading ? (
          <p className="text-sm text-slate">Loading notes…</p>
        ) : filtered.length === 0 ? (
          <EmptyState icon={BookOpen} title="No notes match that" body="Try a different search, or check back when your teachers upload notes."
            action={<button onClick={() => setQuery("")} className="rounded-lg bg-ink-navy px-4 py-2 text-sm font-medium text-parchment">Clear search</button>} />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((n) => <NoteCard key={n.id} note={n} subjectName={subjectMap.get(n.subject_id ?? "") ?? null} />)}
          </div>
        )
      ) : sharedLoading ? (
        <p className="text-sm text-slate">Loading shared notes…</p>
      ) : sharedError ? (
        <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">Shared library could not be loaded: {sharedError}</p>
      ) : sharedNotes.length === 0 ? (
        <EmptyState icon={BookOpen} title="No shared notes yet" body="Materials uploaded by the SchoolPay platform team will appear here." />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {sharedNotes.filter((file) => file.title.toLowerCase().includes(query.toLowerCase()) || (file.subject ?? "").toLowerCase().includes(query.toLowerCase())).map((file) => (
            <article key={file.id} className="surface-card flex flex-col p-5">
              {file.subject && <span className="w-fit rounded-full bg-parchment px-2.5 py-0.5 text-xs text-slate">{file.subject}</span>}
              <h3 className="mt-3 font-display text-lg leading-snug text-ink-navy">{file.title}</h3>
              <p className="mt-3 font-mono text-xs text-slate">{new Date(file.created_at).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}</p>
              <div className="mt-4 flex gap-2">
                <a href={file.file_url} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-ink-navy px-3.5 py-2 text-sm font-medium text-parchment hover:opacity-90">Read notes</a>
                <a href={file.file_url} download className="inline-flex items-center gap-1.5 rounded-lg border border-hairline px-3.5 py-2 text-sm text-ink-navy hover:bg-parchment"><Download className="size-3.5" /> Download</a>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
