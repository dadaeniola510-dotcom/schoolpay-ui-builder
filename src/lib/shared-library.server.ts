/**
 * Shared Library upload — platform-wide teaching material curated by the
 * Super Admin. Files go to the `shared-library` storage bucket; metadata is
 * stored in the shared_library_files table (service-role, bypasses RLS).
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireSuperAdmin } from "./auth-guard.server";

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

export type SharedLibraryUploadInput = {
  kind: "note" | "past_question";
  title: string;
  subject?: string;
  year?: number;
  fileName: string;
  fileBase64: string;
};

export type SharedLibraryUploadResult =
  | { ok: true; fileUrl: string }
  | { ok: false; error: string };

const MAX_BYTES = 25 * 1024 * 1024; // 25 MB

export const uploadSharedLibraryFileServer = createServerFn({ method: "POST" })
  .validator((input: SharedLibraryUploadInput) => input)
  .handler(async ({ data }): Promise<SharedLibraryUploadResult> => {
    const auth = await requireSuperAdmin();
    if (!auth.ok) return { ok: false, error: auth.error };

    const sb = svcClient();

    let buffer: Buffer;
    try {
      buffer = Buffer.from(data.fileBase64, "base64");
    } catch {
      return { ok: false, error: "Could not read the file." };
    }
    if (buffer.length === 0) return { ok: false, error: "The file is empty." };
    if (buffer.length > MAX_BYTES) return { ok: false, error: "File is larger than 25 MB." };

    // Safe path: timestamp + sanitized filename
    const safeName = data.fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80);
    const path = `${Date.now()}_${safeName}`;
    const { error: upErr } = await sb.storage
      .from("shared-library")
      .upload(path, buffer, { upsert: false });
    if (upErr) return { ok: false, error: `Upload failed: ${upErr.message}` };

    const fileUrl = sb.storage.from("shared-library").getPublicUrl(path).data.publicUrl;

    const { error: dbErr } = await sb.from("shared_library_files").insert({
      kind: data.kind,
      title: data.title,
      subject: data.subject ?? null,
      year: data.year ?? null,
      file_name: data.fileName,
      file_url: fileUrl,
      file_size: buffer.length,
      uploaded_by: auth.user.userId,
    });
    if (dbErr) return { ok: false, error: `Saved the file but could not record it: ${dbErr.message}` };

    return { ok: true, fileUrl };
  });
