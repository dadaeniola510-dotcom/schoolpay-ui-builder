/**
 * Authenticated teacher note uploads.
 * Files are stored in the existing public school-documents bucket and linked
 * to the teacher's own school/class in the notes table.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { requireTeacher } from "./auth-guard.server";

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

type UploadInput = {
  schoolId: string;
  classId: string;
  fileName: string;
  mimeType: string;
  fileBase64: string;
};

export const uploadTeacherNoteServer = createServerFn({ method: "POST" })
  .validator((input: UploadInput) => input)
  .handler(async ({ data }) => {
    const auth = await requireTeacher(data.schoolId);
    if (!auth.ok) return { ok: false as const, error: auth.error };
    if (!data.classId || !data.fileName || !data.fileBase64) {
      return { ok: false as const, error: "Choose a class and a file." };
    }

    const sb = svcClient();
    const { data: classRow, error: classError } = await sb
      .from("classes").select("id,name,school_id").eq("id", data.classId)
      .eq("school_id", auth.user.schoolId!).maybeSingle();
    if (classError || !classRow) {
      return { ok: false as const, error: "That class does not belong to your school." };
    }

    const buffer = Buffer.from(data.fileBase64, "base64");
    if (!buffer.length) return { ok: false as const, error: "The selected file is empty." };
    if (buffer.length > 10 * 1024 * 1024) {
      return { ok: false as const, error: "Each file must be 10 MB or smaller." };
    }

    const safeName = data.fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-90);
    const path = `${auth.user.schoolId}/notes/${Date.now()}_${auth.user.userId}_${safeName}`;
    const { error: storageError } = await sb.storage.from("school-documents")
      .upload(path, buffer, { contentType: data.mimeType || "application/octet-stream", upsert: false });
    if (storageError) return { ok: false as const, error: `File upload failed: ${storageError.message}` };

    const fileUrl = sb.storage.from("school-documents").getPublicUrl(path).data.publicUrl;
    const title = data.fileName.replace(/\.[^.]+$/, "");
    const { error: insertError } = await sb.from("notes").insert({
      school_id: auth.user.schoolId,
      class_id: data.classId,
      title,
      file_url: fileUrl,
      created_by: auth.user.userId,
    });
    if (insertError) {
      await sb.storage.from("school-documents").remove([path]);
      return { ok: false as const, error: `Could not save the note: ${insertError.message}` };
    }
    return { ok: true as const, fileUrl, title };
  });
