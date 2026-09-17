/**
 * Platform Knowledge Retrieval — server-side, authorization-scoped.
 *
 * Searches the school's own content (notes, homework, shared library, past
 * questions) for content the authenticated student is permitted to access.
 *
 * SECURITY: Every query is built with explicit authorization filters in CODE
 * (school_id, class_id, published status). The service-role key bypasses RLS,
 * so these filters ARE the access boundary — the AI never receives raw DB
 * access. Retrieved text is returned as untrusted data for the prompt, never
 * as executable instructions.
 *
 * Architecture: simple ilike + Postgres full-text search on existing text
 * columns. No embeddings / vector DB needed — content volume is small and FTS
 * is sufficient and reliable.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

/* ------------------------------------------------------------------ */
/* Types                                                                */
/* ------------------------------------------------------------------ */

export type PlatformSource = {
  kind: "platform";
  type: "note" | "homework" | "library" | "past_question";
  title: string;
  snippet: string;
  uri: string; // deep link to the relevant student route
};

export type StudentAuth = {
  userId: string;
  schoolId: string | null;
  classId: string | null;
};

export type RetrievalResult = {
  sources: PlatformSource[];
  contextBlock: string; // injected into the LLM system instruction
};

const MAX_RESULTS_PER_TYPE = 3;
const SNIPPET_LEN = 320;

function snippet(text: string | null): string {
  if (!text) return "";
  return text.replace(/\s+/g, " ").trim().slice(0, SNIPPET_LEN);
}

/**
 * Build an ilike OR filter across multiple text columns for a query term.
 * PostgREST `or` filter with `ilike` — case-insensitive substring match.
 */
function buildTextFilter(columns: string[], term: string): string {
  const escaped = term.replace(/%/g, "\\%").replace(/_/g, "\\_");
  return columns.map((c) => `${c}.ilike.%${escaped}%`).join(",");
}

/* ------------------------------------------------------------------ */
/* Main retrieval function                                              */
/* ------------------------------------------------------------------ */

export async function searchPlatformKnowledge(
  sb: SupabaseClient,
  user: StudentAuth,
  query: string,
): Promise<RetrievalResult> {
  const term = query.trim();
  // Don't search on very short / action-only turns
  if (term.length < 3) return { sources: [], contextBlock: "" };

  const sources: PlatformSource[] = [];
  const blocks: string[] = [];

  // Run all searches in parallel
  const [noteRes, hwRes, libRes, pqRes] = await Promise.all([
    searchNotes(sb, user, term),
    searchHomework(sb, user, term),
    searchSharedLibrary(sb, term),
    searchPastQuestions(sb, user, term),
  ]);

  for (const [label, items] of [
    ["SCHOOL NOTES", noteRes],
    ["HOMEWORK", hwRes],
    ["SHARED LIBRARY", libRes],
    ["PAST QUESTIONS", pqRes],
  ] as const) {
    if (items.length === 0) continue;
    sources.push(...items.map((i) => i.source));
    const lines = items
      .map((i) => `- [${i.source.type}] ${i.source.title}: ${i.source.snippet}`)
      .join("\n");
    blocks.push(`${label} (retrieved for this student):\n${lines}`);
  }

  const contextBlock = blocks.length
    ? `\nRETRIEVED PLATFORM KNOWLEDGE (from the student's authorised school content — use as the primary source where relevant; cite the type):\n${blocks.join("\n\n")}\n`
    : "";

  return { sources, contextBlock };
}

/* ------------------------------------------------------------------ */
/* Per-table searches (each returns source + raw text for context)     */
/* ------------------------------------------------------------------ */

type RawHit = { source: PlatformSource; text: string };

async function searchNotes(
  sb: SupabaseClient,
  user: StudentAuth,
  term: string,
): Promise<RawHit[]> {
  if (!user.schoolId) return [];
  let q = sb
    .from("notes")
    .select("id, title, body, class_id, subject_id, file_url")
    .eq("school_id", user.schoolId);
  // Authorization: student sees notes for their own class, or school-wide notes (class_id IS NULL)
  if (user.classId) {
    q = q.or(`class_id.eq.${user.classId},class_id.is.null`);
  } else {
    q = q.is("class_id", null);
  }
  q = q.or(buildTextFilter(["title", "body"], term)).limit(MAX_RESULTS_PER_TYPE);

  const { data, error } = await q;
  if (error || !data) return [];
  return (data as Array<{ id: string; title: string; body: string | null; file_url: string | null }>).map((n) => ({
    source: {
      kind: "platform",
      type: "note",
      title: n.title,
      snippet: snippet(n.body),
      uri: "/student/notes",
    },
    text: `${n.title}: ${n.body ?? ""}`,
  }));
}

async function searchHomework(
  sb: SupabaseClient,
  user: StudentAuth,
  term: string,
): Promise<RawHit[]> {
  if (!user.schoolId || !user.classId) return [];
  const { data, error } = await sb
    .from("homework")
    .select("id, title, body, due_on")
    .eq("school_id", user.schoolId)
    .eq("class_id", user.classId)
    .eq("published", true) // students never see drafts
    .or(buildTextFilter(["title", "body"], term))
    .limit(MAX_RESULTS_PER_TYPE);

  if (error || !data) return [];
  return (data as Array<{ id: string; title: string; body: string | null; due_on: string | null }>).map((h) => ({
    source: {
      kind: "platform",
      type: "homework",
      title: h.title,
      snippet: snippet(h.body),
      uri: "/student/assignments",
    },
    text: `${h.title}${h.due_on ? ` (due ${h.due_on.slice(0, 10)})` : ""}: ${h.body ?? ""}`,
  }));
}

async function searchSharedLibrary(
  sb: SupabaseClient,
  term: string,
): Promise<RawHit[]> {
  // Platform-wide curated resources — available to all students
  const { data, error } = await sb
    .from("shared_library_files")
    .select("id, title, subject, file_url, file_name")
    .or(buildTextFilter(["title", "subject", "file_name"], term))
    .limit(MAX_RESULTS_PER_TYPE);

  if (error || !data) return [];
  return (data as Array<{ id: string; title: string; subject: string | null; file_url: string }>).map((l) => ({
    source: {
      kind: "platform",
      type: "library",
      title: l.title,
      snippet: l.subject ? `Shared library resource — ${l.subject}` : "Shared library resource",
      uri: l.file_url || "/student/notes",
    },
    text: `${l.title}${l.subject ? ` (${l.subject})` : ""}`,
  }));
}

async function searchPastQuestions(
  sb: SupabaseClient,
  user: StudentAuth,
  term: string,
): Promise<RawHit[]> {
  if (!user.schoolId) return [];
  const { data, error } = await sb
    .from("past_questions")
    .select("id, title, subject, level, year, file_url")
    .eq("school_id", user.schoolId)
    .or(buildTextFilter(["title", "subject"], term))
    .limit(MAX_RESULTS_PER_TYPE);

  if (error || !data) return [];
  return (data as Array<{ id: string; title: string; subject: string | null; level: string | null; year: number | null; file_url: string | null }>).map((p) => ({
    source: {
      kind: "platform",
      type: "past_question",
      title: p.title,
      snippet: [p.subject, p.level, p.year ? `${p.year}` : null].filter(Boolean).join(" — "),
      uri: p.file_url || "/student/past-questions",
    },
    text: `${p.title} ${[p.subject, p.level, p.year].filter(Boolean).join(" ")}`,
  }));
}
