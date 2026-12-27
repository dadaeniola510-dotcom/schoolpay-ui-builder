/** Homework answers: pupils submit text and/or photos; the class teacher reviews and scores. */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireAuth, requireTeacher } from "./auth-guard.server";

function svc() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  return createClient(m ? `https://${m[1]}.supabase.co` : url, key, { auth: { persistSession: false } });
}

const TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
type Ok<T> = { ok: true } & T;
type Err = { ok: false; error: string };

export type MySubmission = {
  homeworkId: string;
  body: string | null;
  fileUrls: string[];
  score: number | null;
  feedback: string | null;
  submittedAt: string;
};

export const submitHomeworkServer = createServerFn({ method: "POST" })
  .validator(
    (input: { homeworkId: string; body: string; files: { name: string; mimeType: string; base64: string }[] }) => input,
  )
  .handler(async ({ data }): Promise<Ok<object> | Err> => {
    const auth = await requireAuth();
    if (!auth.ok) return auth;
    if (auth.user.role !== "student") return { ok: false, error: "Only pupils can submit homework." };
    const sb = svc();
    const { data: pupil } = await sb.from("pupils").select("id, school_id, class_id").eq("student_user_id", auth.user.userId).maybeSingle();
    if (!pupil) return { ok: false, error: "Pupil record not found." };
    const { data: hw } = await sb.from("homework").select("id, school_id, class_id, published, due_on").eq("id", data.homeworkId).maybeSingle();
    if (!hw || hw.school_id !== pupil.school_id || !hw.published) return { ok: false, error: "Homework not found." };
    if (hw.class_id && hw.class_id !== pupil.class_id) return { ok: false, error: "This homework is for another class." };

    const body = (data.body ?? "").trim().slice(0, 8000);
    const files = data.files ?? [];
    if (!body && files.length === 0) return { ok: false, error: "Write your answer or attach a photo of your work." };
    if (files.length > 3) return { ok: false, error: "You can attach up to 3 files." };

    const { data: existing } = await sb.from("homework_submissions").select("id, graded_at, file_urls").eq("homework_id", hw.id).eq("pupil_id", pupil.id).maybeSingle();
    if (existing?.graded_at) return { ok: false, error: "Your teacher has already marked this, so it can't be changed." };

    const urls: string[] = [];
    for (const f of files) {
      if (!TYPES.includes(f.mimeType)) return { ok: false, error: "Attach photos (JPG, PNG) or PDF files only." };
      const buf = Buffer.from(f.base64 ?? "", "base64");
      if (!buf.length || buf.length > 5 * 1024 * 1024) return { ok: false, error: "Each file must be under 5 MB." };
      const safe = f.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-70);
      const path = `${pupil.school_id}/submissions/${hw.id}/${pupil.id}_${Date.now()}_${safe}`;
      const { error } = await sb.storage.from("homework-files").upload(path, buf, { contentType: f.mimeType, upsert: false });
      if (error) return { ok: false, error: `Upload failed: ${error.message}` };
      urls.push(sb.storage.from("homework-files").getPublicUrl(path).data.publicUrl);
    }
    const row = {
      homework_id: hw.id,
      pupil_id: pupil.id,
      body: body || null,
      file_urls: files.length ? urls : existing?.file_urls ?? [],
      submitted_at: new Date().toISOString(),
    };
    const { error } = await sb.from("homework_submissions").upsert(row, { onConflict: "homework_id,pupil_id" });
    if (error) return { ok: false, error: "Could not save your answer. Please try again." };
    return { ok: true };
  });

export const getMySubmissionsServer = createServerFn({ method: "POST" })
  .validator((input: Record<string, never>) => input)
  .handler(async (): Promise<Ok<{ items: MySubmission[] }> | Err> => {
    const auth = await requireAuth();
    if (!auth.ok) return auth;
    const sb = svc();
    const { data: pupil } = await sb.from("pupils").select("id").eq("student_user_id", auth.user.userId).maybeSingle();
    if (!pupil) return { ok: true, items: [] };
    const { data } = await sb.from("homework_submissions").select("homework_id, body, file_urls, score, feedback, submitted_at").eq("pupil_id", pupil.id);
    return {
      ok: true,
      items: (data ?? []).map((r) => ({
        homeworkId: r.homework_id as string,
        body: r.body as string | null,
        fileUrls: (r.file_urls as string[]) ?? [],
        score: r.score != null ? Number(r.score) : null,
        feedback: r.feedback as string | null,
        submittedAt: r.submitted_at as string,
      })),
    };
  });

export type StaffSubmission = MySubmission & { id: string; pupilId: string; pupilName: string };

export const listSubmissionsServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string; homeworkId: string }) => input)
  .handler(async ({ data }): Promise<Ok<{ items: StaffSubmission[]; classSize: number }> | Err> => {
    const auth = await requireTeacher(data.schoolId);
    if (!auth.ok) return auth;
    const sb = svc();
    const { data: hw } = await sb.from("homework").select("id, class_id").eq("id", data.homeworkId).eq("school_id", data.schoolId).maybeSingle();
    if (!hw) return { ok: false, error: "Homework not found." };
    const [subs, pupils] = await Promise.all([
      sb.from("homework_submissions").select("id, homework_id, pupil_id, body, file_urls, score, feedback, submitted_at").eq("homework_id", hw.id).order("submitted_at", { ascending: true }),
      hw.class_id
        ? sb.from("pupils").select("id, first_name, last_name").eq("school_id", data.schoolId).eq("class_id", hw.class_id).eq("active", true)
        : sb.from("pupils").select("id, first_name, last_name").eq("school_id", data.schoolId).eq("active", true),
    ]);
    const names = new Map((pupils.data ?? []).map((p) => [p.id as string, [p.first_name, p.last_name].filter(Boolean).join(" ")]));
    return {
      ok: true,
      classSize: pupils.data?.length ?? 0,
      items: (subs.data ?? []).map((r) => ({
        id: r.id as string,
        pupilId: r.pupil_id as string,
        pupilName: names.get(r.pupil_id as string) ?? "Pupil",
        homeworkId: r.homework_id as string,
        body: r.body as string | null,
        fileUrls: (r.file_urls as string[]) ?? [],
        score: r.score != null ? Number(r.score) : null,
        feedback: r.feedback as string | null,
        submittedAt: r.submitted_at as string,
      })),
    };
  });

export const gradeSubmissionServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string; submissionId: string; score: number | null; feedback: string }) => input)
  .handler(async ({ data }): Promise<Ok<object> | Err> => {
    const auth = await requireTeacher(data.schoolId);
    if (!auth.ok) return auth;
    const sb = svc();
    const { data: sub } = await sb.from("homework_submissions").select("id, homework_id").eq("id", data.submissionId).maybeSingle();
    if (!sub) return { ok: false, error: "Submission not found." };
    const { data: hw } = await sb.from("homework").select("id").eq("id", sub.homework_id).eq("school_id", data.schoolId).maybeSingle();
    if (!hw) return { ok: false, error: "Not allowed." };
    const score = data.score == null || Number.isNaN(Number(data.score)) ? null : Number(data.score);
    if (score != null && (score < 0 || score > 1000)) return { ok: false, error: "Enter a valid score." };
    const { error } = await sb
      .from("homework_submissions")
      .update({ score, feedback: (data.feedback ?? "").trim().slice(0, 1000) || null, graded_at: new Date().toISOString() })
      .eq("id", sub.id);
    if (error) return { ok: false, error: "Could not save." };
    return { ok: true };
  });
