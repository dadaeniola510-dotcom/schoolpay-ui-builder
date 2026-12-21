/**
 * Calendar event creation — server function (runs on the server, never
 * shipped to the browser). Uses the Supabase service role key to bypass
 * RLS and insert into calendar_events.
 *
 * The calendar_events table has a dedicated `type` column (text, default
 * 'Event'). We insert the type directly into that column and the
 * description as a plain description — no parsing convention.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { requireAuth } from "./auth-guard.server";

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

export type CreateCalendarEventInput = {
  title: string;
  type: string;
  startsAt: string;
  endsAt: string | null;
  description: string | null;
  schoolId: string;
  userId: string;
};

export type CreateCalendarEventResult =
  | { ok: true; event: { id: string } }
  | { ok: false; error: string };

export const createCalendarEvent = createServerFn({ method: "POST" })
  .validator((input: CreateCalendarEventInput) => input)
  .handler(async ({ data }): Promise<CreateCalendarEventResult> => {
    const auth = await requireAuth();
    if (!auth.ok) return { ok: false, error: auth.error };
    if (
      auth.user.schoolId !== data.schoolId ||
      !["owner", "principal", "admin", "super_admin"].includes(auth.user.role)
    ) {
      return { ok: false, error: "You can't add events for this school." };
    }
    if (!data.title.trim()) return { ok: false, error: "Event title is required." };
    if (!data.type) return { ok: false, error: "Event type is required." };
    if (!data.startsAt) return { ok: false, error: "Start date is required." };
    if (!data.schoolId) return { ok: false, error: "School ID is required." };

    const sb = svcClient();
    const { data: event, error } = await sb
      .from("calendar_events")
      .insert({
        school_id: data.schoolId,
        title: data.title.trim(),
        type: data.type,
        description: data.description?.trim() || null,
        starts_at: data.startsAt,
        ends_at: data.endsAt || null,
        created_by: auth.user.userId,
      })
      .select("id")
      .single();

    if (error) return { ok: false, error: error.message };
    return { ok: true, event: { id: event.id } };
  });
