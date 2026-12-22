/**
 * Turn an uploaded PDF of exam questions into structured questions.
 *
 * The PDF is sent to Gemini (which reads PDFs natively, including scans), and
 * the answer comes back as JSON. Nothing is saved here: the teacher reviews and
 * edits the draft, then adds the questions with addQuestionServer.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { requireAuth } from "./auth-guard.server";

export type DraftQuestion = {
  text: string;
  type: "mcq" | "true_false" | "short_answer";
  options: string[];
  /** Index of the correct option (mcq) or 0 for True / 1 for False. -1 when the PDF gives no answer. */
  correctIndex: number;
  marks: number;
  explanation: string;
};

export type ImportResult =
  | { ok: true; questions: DraftQuestion[]; missingAnswers: number }
  | { ok: false; error: string };

const MAX_BASE64 = 4_000_000; // ~3 MB PDF; Vercel limits request bodies to ~4.5 MB

function svc() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  return createClient(m ? `https://${m[1]}.supabase.co` : url, key, { auth: { persistSession: false } });
}

const PROMPT = `You are reading a school exam paper. Extract EVERY question into JSON.
Return ONLY a JSON array. Each item:
{"text": string, "type": "mcq" | "true_false" | "short_answer", "options": string[], "correctIndex": number, "marks": number, "explanation": string}
Rules:
- Copy the question wording exactly; fix only obvious typos. Do not invent questions.
- mcq: "options" holds the choices WITHOUT their letters (no "A.", "B)"). correctIndex is the 0-based index of the right choice taken from an answer key if the paper has one, otherwise -1. Never guess.
- true_false: options is ["True","False"]; correctIndex 0 for True, 1 for False, or -1 if unknown.
- short_answer: options is []; correctIndex is -1.
- marks: use the marks shown for the question; if none shown use 1.
- explanation: "" unless the paper gives one.
- Ignore headings, instructions, names, page numbers and school details.`;

export const importQuestionsFromPdfServer = createServerFn({ method: "POST" })
  .validator((input: { examId: string; base64: string }) => input)
  .handler(async ({ data }): Promise<ImportResult> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    if (!["principal", "teacher", "owner", "admin", "super_admin"].includes(auth.user.role)) {
      return { ok: false, error: "Not authorized." };
    }
    const sb = svc();
    const { data: exam } = await sb.from("exams").select("id,school_id,created_by,status").eq("id", data.examId).maybeSingle();
    if (!exam || (exam.school_id !== auth.user.schoolId && !["admin", "super_admin"].includes(auth.user.role))) {
      return { ok: false, error: "Exam not found." };
    }
    if (auth.user.role === "teacher" && exam.created_by !== auth.user.userId) {
      return { ok: false, error: "You can only add questions to exams you created." };
    }
    if (exam.status !== "draft") return { ok: false, error: "Questions can only be changed while the exam is a draft." };

    const b64 = (data.base64 ?? "").replace(/^data:application\/pdf;base64,/, "");
    if (!b64 || b64.length > MAX_BASE64) {
      return { ok: false, error: "That PDF is too big. Use one under 3 MB (split long papers into parts)." };
    }
    if (!b64.startsWith("JVBER")) return { ok: false, error: "That file does not look like a PDF." };

    const key = (process.env["GEMINI_API_KEY"] ?? "").trim().replace(/^["']|["']$/g, "");
    if (!key) return { ok: false, error: "PDF import is not switched on yet. Ask your administrator to set the AI key." };

    const models = [(process.env["GEMINI_MODEL"] ?? "").trim() || "gemini-2.5-flash", "gemini-2.0-flash", "gemini-flash-latest"];
    let text = "";
    let lastErr = "";
    for (const model of [...new Set(models)]) {
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ inline_data: { mime_type: "application/pdf", data: b64 } }, { text: PROMPT }] }],
            generationConfig: { response_mime_type: "application/json", temperature: 0.1 },
          }),
        });
        const json: any = await res.json().catch(() => ({}));
        if (res.status === 404) { lastErr = "model not found"; continue; }
        if (!res.ok) { lastErr = json?.error?.message ?? `HTTP ${res.status}`; break; }
        text = json?.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? "").join("") ?? "";
        if (text) break;
        lastErr = "empty answer";
      } catch (e: any) {
        lastErr = e?.message ?? "network error";
      }
    }
    if (!text) {
      console.error("[exam-import] failed:", lastErr);
      return { ok: false, error: "We could not read that PDF right now. Please try again, or add the questions by hand." };
    }

    let raw: any;
    try {
      raw = JSON.parse(text.trim().replace(/^```json\s*|\s*```$/g, ""));
    } catch {
      return { ok: false, error: "We could not make sense of that PDF. Try a clearer copy, or add the questions by hand." };
    }
    if (!Array.isArray(raw)) return { ok: false, error: "No questions were found in that PDF." };

    const questions: DraftQuestion[] = [];
    for (const q of raw.slice(0, 100)) {
      const qt = String(q?.text ?? "").trim().slice(0, 2000);
      if (!qt) continue;
      const type = q?.type === "true_false" || q?.type === "short_answer" ? q.type : "mcq";
      let options: string[] = Array.isArray(q?.options) ? q.options.map((o: any) => String(o ?? "").trim().slice(0, 500)).filter(Boolean).slice(0, 6) : [];
      if (type === "true_false") options = ["True", "False"];
      if (type === "short_answer") options = [];
      if (type === "mcq" && options.length < 2) continue;
      let ci = Number.isInteger(q?.correctIndex) ? q.correctIndex : -1;
      if (ci < 0 || ci >= options.length) ci = -1;
      const marks = Math.min(100, Math.max(1, Math.floor(Number(q?.marks) || 1)));
      questions.push({ text: qt, type, options, correctIndex: type === "short_answer" ? -1 : ci, marks, explanation: String(q?.explanation ?? "").slice(0, 1000) });
    }
    if (questions.length === 0) return { ok: false, error: "No questions were found in that PDF." };
    return { ok: true, questions, missingAnswers: questions.filter((q) => q.type !== "short_answer" && q.correctIndex < 0).length };
  });
