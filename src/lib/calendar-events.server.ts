/**
 * Calendar event creation — server function (runs on the server, never
 * shipped to the browser). Uses the Supabase service role key to bypass
 * RLS and insert into calendar_events.
 *
 * The calendar_events table has no dedicated `type` column (we cannot add
 * one without DDL access from the sandbox). Event type is stored in the
 * `description` field using the convention `"type — description"` (or just
 * `"type"` when no description is provided). The calendar page parses
 * this to extract the type for pill colouring and the description for display.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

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
    if (!data.title.trim()) return { ok: false, error: "Event title is required." };
    if (!data.type) return { ok: false, error: "Event type is required." };
    if (!data.startsAt) return { ok: false, error: "Start date is required." };
    if (!data.schoolId) return { ok: false, error: "School ID is required." };

    // Combine type and description into the description column
    const desc = data.description?.trim()
      ? `${data.type} — ${data.description.trim()}`
      : data.type;

    const sb = svcClient();
    const { data: event, error } = await sb
      .from("calendar_events")
      .insert({
        school_id: data.schoolId,
        title: data.title.trim(),
        description: desc,
        starts_at: data.startsAt,
        ends_at: data.endsAt || null,
        created_by: data.userId,
      })
      .select("id")
      .single();

    if (error) return { ok: false, error: error.message };
    return { ok: true, event: { id: event.id } };
  });
