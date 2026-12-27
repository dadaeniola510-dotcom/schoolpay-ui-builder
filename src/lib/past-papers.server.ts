/**
 * Past-question bank. A paper is one exam body + subject + year (e.g. WAEC · Mathematics · 1999) and can hold
 * a PDF plus individual questions that pupils practise at random. The principal uploads for their school;
 * the platform admin uploads papers every school can use. A paper that already exists cannot be uploaded twice.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireAuth } from "./auth-guard.server";

function svc() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  return createClient(m ? `https://${m[1]}.supabase.co` : url, key, { auth: { persistSession: false } });
}

type Err = { ok: false; error: string };
export type PaperRow = {
  id: string;
  examBody: string;
  subject: string;
  year: number;
  title: string;
  fileUrl: string | null;
  questionCount: number;
  scope: "school" | "platform";
  createdAt: string;
};

export const EXAM_BODIES = ["WAEC", "NECO", "JAMB", "BECE", "Common Entrance", "Mock", "Other"] as const;

async function actor() {
  const auth = await requireAuth();
  if (!auth.ok) return { ok: false as const, error: auth.error };
  const r = auth.user.role;
  const platform = r === "super_admin" || r === "admin";
  const school = (r === "principal" || r === "owner") && !!auth.user.schoolId;
  if (!platform && !school) return { ok: false as const, error: "Only the principal or platform admin can manage past papers." };
  return { ok: true as const, user: auth.user, platform };
}

function toRow(r: Record<string, unknown>): PaperRow {
  return {
    id: r["id"] as string,
    examBody: r["exam_body"] as string,
    subject: r["subject"] as string,
    year: Number(r["year"]),
    title: r["title"] as string,
    fileUrl: (r["file_url"] as string) ?? null,
    questionCount: Number(r["question_count"] ?? 0),
    scope: r["school_id"] ? "school" : "platform",
    createdAt: r["created_at"] as string,
  };
}

/** Papers the caller can see: their own scope for managers, platform + own school for everyone else. */
export const listPapersServer = createServerFn({ method: "POST" })
  .validator((input: Record<string, never>) => input)
  .handler(async (): Promise<{ ok: true; papers: PaperRow[]; canManage: boolean } | Err> => {
    const auth = await requireAuth();
    if (!auth.ok) return auth;
    const sb = svc();
    let schoolId = auth.user.schoolId ?? null;
    if (!schoolId) {
      const { data: kid } = await sb.from("pupils").select("school_id").eq("parent_id", auth.user.userId).limit(1);
      schoolId = (kid?.[0]?.school_id as string) ?? null;
    }
    const platformUser = auth.user.role === "super_admin" || auth.user.role === "admin";
    let q = sb.from("question_papers").select("*").order("year", { ascending: false });
    if (platformUser) q = q.is("school_id", null);
    else q = schoolId ? q.or(`school_id.is.null,school_id.eq.${schoolId}`) : q.is("school_id", null);
    const { data, error } = await q;
    if (error) return { ok: false, error: "Could not load papers." };
    const canManage = platformUser || ((auth.user.role === "principal" || auth.user.role === "owner") && !!schoolId);
    return { ok: true, papers: (data ?? []).map(toRow), canManage };
  });

export const checkPaperServer = createServerFn({ method: "POST" })
  .validator((input: { examBody: string; subject: string; year: number }) => input)
  .handler(async ({ data }): Promise<{ ok: true; exists: boolean; where?: "your school" | "the platform" } | Err> => {
    const a = await actor();
    if (!a.ok) return a;
    const sb = svc();
    const { data: rows } = await sb
      .from("question_papers")
      .select("school_id")
      .ilike("exam_body", data.examBody.trim())
      .ilike("subject", data.subject.trim())
      .eq("year", data.year);
    const hit = (rows ?? []).find((r) => r.school_id === null || (!a.platform && r.school_id === a.user.schoolId));
    if (!hit) return { ok: true, exists: false };
    return { ok: true, exists: true, where: hit.school_id === null ? "the platform" : "your school" };
  });

export type PaperQuestionInput = { text: string; options: string[]; correctIndex: number; explanation: string };

export const createPaperServer = createServerFn({ method: "POST" })
  .validator(
    (input: {
      examBody: string;
      subject: string;
      year: number;
      questions: PaperQuestionInput[];
      file: { name: string; mimeType: string; base64: string } | null;
    }) => input,
  )
  .handler(async ({ data }): Promise<{ ok: true; id: string; added: number } | Err> => {
    const a = await actor();
    if (!a.ok) return a;
    const examBody = data.examBody.trim();
    const subject = data.subject.trim();
    const year = Number(data.year);
    if (!examBody || !subject) return { ok: false, error: "Choose the exam body and subject." };
    if (!Number.isInteger(year) || year < 1960 || year > new Date().getFullYear() + 1) return { ok: false, error: "Enter a valid year." };
    const qs = data.questions ?? [];
    if (qs.length === 0 && !data.file) return { ok: false, error: "Add the questions, a PDF, or both." };
    if (qs.length > 400) return { ok: false, error: "Upload at most 400 questions at a time." };
    for (const [i, q] of qs.entries()) {
      const opts = (q.options ?? []).map((o) => o.trim()).filter(Boolean);
      if (!q.text?.trim() || opts.length < 2 || q.correctIndex < 0 || q.correctIndex >= opts.length) {
        return { ok: false, error: `Question ${i + 1} needs text, at least 2 options and a marked answer.` };
      }
    }
    const sb = svc();
    const schoolId = a.platform ? null : a.user.schoolId!;

    // Duplicate: platform copy blocks everyone; a school copy blocks that school.
    const { data: rows } = await sb.from("question_papers").select("school_id").ilike("exam_body", examBody).ilike("subject", subject).eq("year", year);
    const dup = (rows ?? []).find((r) => r.school_id === null || r.school_id === schoolId);
    if (dup) {
      return { ok: false, error: `${examBody} ${subject} ${year} is already uploaded${dup.school_id === null ? " on the platform" : ""}. Nothing was added.` };
    }

    let fileUrl: string | null = null;
    if (data.file) {
      if (!["application/pdf", "image/png", "image/jpeg"].includes(data.file.mimeType)) return { ok: false, error: "The paper file must be a PDF or an image." };
      const buf = Buffer.from(data.file.base64 ?? "", "base64");
      if (!buf.length || buf.length > 15 * 1024 * 1024) return { ok: false, error: "The file must be under 15 MB." };
      const safe = data.file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-70);
      const bucket = schoolId ? "school-notes" : "shared-library";
      const path = `${schoolId ? `${schoolId}/papers/` : "papers/"}${Date.now()}_${safe}`;
      const { error } = await sb.storage.from(bucket).upload(path, buf, { contentType: data.file.mimeType, upsert: false });
      if (error) return { ok: false, error: `Upload failed: ${error.message}` };
      fileUrl = sb.storage.from(bucket).getPublicUrl(path).data.publicUrl;
    }

    const { data: paper, error: pErr } = await sb
      .from("question_papers")
      .insert({ school_id: schoolId, exam_body: examBody, subject, year, title: `${examBody} ${subject} ${year}`, file_url: fileUrl, question_count: qs.length, created_by: a.user.userId })
      .select("id")
      .single();
    if (pErr || !paper) {
      return { ok: false, error: pErr?.code === "23505" ? `${examBody} ${subject} ${year} is already uploaded.` : "Could not save the paper." };
    }
    if (qs.length > 0) {
      const { error: qErr } = await sb.from("bank_questions").insert(
        qs.map((q, i) => ({
          paper_id: paper.id,
          position: i + 1,
          question_text: q.text.trim(),
          options: q.options.map((o) => o.trim()).filter(Boolean).map((text) => ({ text })),
          correct_index: q.correctIndex,
          explanation: q.explanation?.trim() || null,
        })),
      );
      if (qErr) {
        await sb.from("question_papers").delete().eq("id", paper.id);
        return { ok: false, error: "Could not save the questions. Nothing was added." };
      }
    }
    await sb.from("audit_log").insert({ actor: a.user.userId, school_id: schoolId, action: "past_paper_uploaded", entity: "question_paper", entity_id: paper.id, meta: { title: `${examBody} ${subject} ${year}`, questions: qs.length } });
    return { ok: true, id: paper.id, added: qs.length };
  });

export const deletePaperServer = createServerFn({ method: "POST" })
  .validator((input: { id: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true } | Err> => {
    const a = await actor();
    if (!a.ok) return a;
    const sb = svc();
    const { data: p } = await sb.from("question_papers").select("id, school_id, title").eq("id", data.id).maybeSingle();
    if (!p) return { ok: false, error: "Paper not found." };
    if (a.platform ? p.school_id !== null : p.school_id !== a.user.schoolId) return { ok: false, error: "You can only remove your own papers." };
    const { error } = await sb.from("question_papers").delete().eq("id", p.id);
    if (error) return { ok: false, error: "Could not delete." };
    await sb.from("audit_log").insert({ actor: a.user.userId, school_id: p.school_id, action: "past_paper_deleted", entity: "question_paper", entity_id: p.id, meta: { title: p.title } });
    return { ok: true };
  });

// ---------------------------------------------------------------- practice (pupils)

export type PracticeFilter = { subject: string | null; examBody: string | null; paperId: string | null };

export const practiceOptionsServer = createServerFn({ method: "POST" })
  .validator((input: Record<string, never>) => input)
  .handler(async (): Promise<{ ok: true; groups: { examBody: string; subject: string; questions: number }[] } | Err> => {
    const r = await listPapersServer({ data: {} });
    if (!r.ok) return r;
    const m = new Map<string, { examBody: string; subject: string; questions: number }>();
    for (const p of r.papers) {
      if (p.questionCount === 0) continue;
      const k = `${p.examBody}|${p.subject}`.toLowerCase();
      const g = m.get(k) ?? { examBody: p.examBody, subject: p.subject, questions: 0 };
      g.questions += p.questionCount;
      m.set(k, g);
    }
    return { ok: true, groups: [...m.values()].sort((a, b) => a.subject.localeCompare(b.subject)) };
  });

export type PracticeQuestion = { id: string; text: string; options: string[]; paper: string };

export const startPracticeServer = createServerFn({ method: "POST" })
  .validator((input: PracticeFilter & { count: number }) => input)
  .handler(async ({ data }): Promise<{ ok: true; questions: PracticeQuestion[] } | Err> => {
    const list = await listPapersServer({ data: {} });
    if (!list.ok) return list;
    let papers = list.papers.filter((p) => p.questionCount > 0);
    if (data.paperId) papers = papers.filter((p) => p.id === data.paperId);
    if (data.subject) papers = papers.filter((p) => p.subject.toLowerCase() === data.subject!.toLowerCase());
    if (data.examBody) papers = papers.filter((p) => p.examBody.toLowerCase() === data.examBody!.toLowerCase());
    if (papers.length === 0) return { ok: false, error: "No questions match that choice yet." };
    const sb = svc();
    const { data: rows } = await sb.from("bank_questions").select("id, question_text, options, paper_id").in("paper_id", papers.map((p) => p.id)).limit(5000);
    const title = new Map(papers.map((p) => [p.id, p.title]));
    const pool = [...(rows ?? [])];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j]!, pool[i]!];
    }
    const n = Math.max(5, Math.min(60, Math.floor(data.count) || 20));
    return {
      ok: true,
      questions: pool.slice(0, n).map((r) => ({
        id: r.id as string,
        text: r.question_text as string,
        options: ((r.options as { text: string }[]) ?? []).map((o) => o.text),
        paper: title.get(r.paper_id as string) ?? "",
      })),
    };
  });

export const gradePracticeServer = createServerFn({ method: "POST" })
  .validator((input: { answers: { id: string; selected: number | null }[] }) => input)
  .handler(
    async ({ data }): Promise<
      { ok: true; score: number; total: number; review: { id: string; correctIndex: number; selected: number | null; explanation: string | null }[] } | Err
    > => {
      const auth = await requireAuth();
      if (!auth.ok) return auth;
      const ids = (data.answers ?? []).map((a) => a.id).slice(0, 100);
      const sb = svc();
      const { data: rows } = await sb.from("bank_questions").select("id, correct_index, explanation").in("id", ids);
      const key = new Map((rows ?? []).map((r) => [r.id as string, r]));
      let score = 0;
      const review = data.answers.slice(0, 100).flatMap((a) => {
        const k = key.get(a.id);
        if (!k) return [];
        if (a.selected === k.correct_index) score++;
        return [{ id: a.id, correctIndex: Number(k.correct_index), selected: a.selected, explanation: (k.explanation as string) ?? null }];
      });
      return { ok: true, score, total: review.length, review };
    },
  );
