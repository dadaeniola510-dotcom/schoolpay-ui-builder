import { createFileRoute } from "@tanstack/react-router";
import { BookOpen, Download, Search } from "lucide-react";
import { useMemo, useState } from "react";

import { EmptyState, PageHeader } from "@/components/student/StudentShell";
import { schoolNotes, sharedNotes, subjects, type Note } from "@/data/student-mock";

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

function NoteCard({ note }: { note: Note }) {
  return (
    <article className="surface-card flex flex-col p-5">
      <span className="w-fit rounded-full bg-parchment px-2.5 py-0.5 text-xs text-slate">
        {note.subject}
      </span>
      <h3 className="mt-3 font-display text-lg leading-snug text-ink-navy">{note.title}</h3>
      <p className="mt-1 text-sm text-slate">{note.author}</p>
      <p className="mt-3 font-mono text-xs text-slate">
        {note.id} · {note.pages} pages · updated {note.updated}
      </p>
      <div className="mt-4 flex gap-2">
        <button className="rounded-lg bg-ink-navy px-3.5 py-2 text-sm font-medium text-parchment transition-opacity hover:opacity-90">
          Read notes
        </button>
        <button className="inline-flex items-center gap-1.5 rounded-lg border border-hairline px-3.5 py-2 text-sm text-ink-navy transition-colors hover:bg-parchment">
          <Download className="size-3.5" /> Download
        </button>
      </div>
    </article>
  );
}

function NotesPage() {
  const [tab, setTab] = useState<Tab>("school");
  const [query, setQuery] = useState("");
  const [subject, setSubject] = useState("All subjects");

  const source = tab === "school" ? schoolNotes : sharedNotes;

  const filtered = useMemo(
    () =>
      source.filter(
        (n) =>
          (subject === "All subjects" || n.subject === subject) &&
          (n.title.toLowerCase().includes(query.toLowerCase()) ||
            n.subject.toLowerCase().includes(query.toLowerCase())),
      ),
    [source, subject, query],
  );

  return (
    <>
      <PageHeader
        title="Notes"
        subtitle="Read along with what your teachers taught, or go wider with the shared library."
      />

      <div className="mb-6 flex w-fit gap-1 rounded-xl border border-hairline bg-pure-white p-1">
        {(
          [
            ["school", "My School's Notes"],
            ["shared", "Shared Library"],
          ] as const
        ).map(([key, label]) => (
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
        <select
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          aria-label="Filter by subject"
          className="rounded-xl border border-hairline bg-pure-white px-3 py-2.5 text-sm text-ink-navy outline-none focus:border-brass-gold"
        >
          {["All subjects", ...subjects].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No notes match that"
          body="Try a different subject or clear your search to see everything available."
          action={
            <button
              onClick={() => {
                setQuery("");
                setSubject("All subjects");
              }}
              className="rounded-lg bg-ink-navy px-4 py-2 text-sm font-medium text-parchment"
            >
              Clear filters
            </button>
          }
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((n) => (
            <NoteCard key={n.id} note={n} />
          ))}
        </div>
      )}
    </>
  );
}
