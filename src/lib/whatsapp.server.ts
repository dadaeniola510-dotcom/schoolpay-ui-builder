/**
 * WhatsApp Business Cloud API integration — server functions.
 *
 * All Meta Graph API calls happen server-side. The access token is stored in
 * the `whatsapp_config` table (via the service-role key) and is NEVER returned
 * to the browser — server functions return only masked values and a boolean
 * `connected` flag.
 *
 * Connection status is determined by a live call to the Meta phone-number
 * endpoint, so the UI always reflects the real state of the token.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireSchoolAdmin } from "./auth-guard.server";

const META_API_VERSION = "v21.0";
const META_API_BASE = `https://graph.facebook.com/${META_API_VERSION}`;

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type WhatsAppConnectionState =
  | "connected"
  | "not_connected"
  | "invalid_credentials"
  | "token_expired"
  | "api_error";

export type WhatsAppStatus = {
  state: WhatsAppConnectionState;
  connected: boolean;
  phoneNumberId: string | null;
  businessId: string | null;
  displayPhone: string | null;
  qualityRating: string | null;
  lastTestedAt: string | null;
  lastTestOk: boolean | null;
  errorMessage: string | null;
};

export type ConnectWhatsAppInput = {
  schoolId: string;
  accessToken: string;
  phoneNumberId: string;
  businessAccountId: string;
};

export type ConnectWhatsAppResult =
  | { ok: true; displayPhone: string | null }
  | { ok: false; error: string };

export type SendTestResult =
  | { ok: true; messageId: string }
  | { ok: false; error: string };

export type AnnouncementResult =
  | { ok: true; sent: number; failed: number }
  | { ok: false; error: string };

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

/** Mask a token for display: show first 4 + last 4 chars. */
function maskToken(v: string | null | undefined): string | null {
  if (!v) return null;
  if (v.length <= 10) return "•".repeat(v.length);
  return v.slice(0, 4) + "•".repeat(8) + v.slice(-4);
}

/** Normalize a phone number to international format without '+' or spaces. */
function normalizePhone(phone: string): string {
  let p = phone.replace(/[^\d]/g, "");
  // If it starts with 0 and is 11 digits, assume Nigeria (234)
  if (p.startsWith("0") && p.length === 11) {
    p = "234" + p.slice(1);
  }
  return p;
}

/** Look up the whatsapp_config row for a school (service-role, bypasses RLS). */
async function getConfig(sb: ReturnType<typeof svcClient>, schoolId: string) {
  const { data, error } = await sb
    .from("whatsapp_config")
    .select("*")
    .eq("school_id", schoolId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/**
 * Query the Meta Graph API for the phone number's display info.
 * Returns `{ ok, displayPhone, qualityRating, error, state }`.
 * This is the single point that classifies connection state.
 */
async function probePhoneNumber(
  accessToken: string,
  phoneNumberId: string,
): Promise<{
  ok: boolean;
  displayPhone: string | null;
  qualityRating: string | null;
  state: WhatsAppConnectionState;
  error: string | null;
}> {
  try {
    const res = await fetch(`${META_API_BASE}/${phoneNumberId}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (res.ok) {
      const json: any = await res.json();
      return {
        ok: true,
        displayPhone: json.display_phone_number ?? null,
        qualityRating: json.quality_rating ?? null,
        state: "connected",
        error: null,
      };
    }

    // Classify the error
    const body: any = await res.json().catch(() => ({}));
    const msg: string = body?.error?.message ?? `HTTP ${res.status}`;
    const code: number = body?.error?.code ?? res.status;

    if (res.status === 401 || code === 190) {
      // 190 = "Invalid OAuth access token" or "Session has been expired"
      return { ok: false, displayPhone: null, qualityRating: null, state: "token_expired", error: msg };
    }
    if (res.status === 403 || code === 200) {
      // 200 = "Permissions error"
      return { ok: false, displayPhone: null, qualityRating: null, state: "invalid_credentials", error: msg };
    }
    if (res.status === 404) {
      return { ok: false, displayPhone: null, qualityRating: null, state: "invalid_credentials", error: "Phone Number ID not found. Check the ID from your Meta App dashboard." };
    }
    return { ok: false, displayPhone: null, qualityRating: null, state: "api_error", error: msg };
  } catch (e: any) {
    return { ok: false, displayPhone: null, qualityRating: null, state: "api_error", error: `Could not reach Meta API: ${e?.message ?? e}` };
  }
}

/* ------------------------------------------------------------------ */
/* Get status (never returns the access token)                        */
/* ------------------------------------------------------------------ */

export const getWhatsAppStatusServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true; status: WhatsAppStatus } | { ok: false; error: string }> => {
    const auth = await requireSchoolAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };

    const sb = svcClient();
    const cfg = await getConfig(sb, data.schoolId).catch(() => null);

    if (!cfg || !cfg.api_key || !cfg.phone_id) {
      return {
        ok: true,
        status: {
          state: "not_connected",
          connected: false,
          phoneNumberId: cfg?.phone_id ?? null,
          businessId: cfg?.business_id ?? null,
          displayPhone: null,
          qualityRating: null,
          lastTestedAt: cfg?.last_tested_at ?? null,
          lastTestOk: cfg?.last_test_ok ?? null,
          errorMessage: null,
        },
      };
    }

    // Live probe to determine the real state
    const probe = await probePhoneNumber(cfg.api_key, cfg.phone_id);

    // The `connected` flag is the source of truth for whether the school has an
    // active integration. A disconnected account (connected = false) must read
    // as "not connected" even if the token still happens to validate against
    // Meta, so the status badge and the send-blocking check always agree —
    // otherwise the UI says "Connected" while sending is blocked as not connected.
    const disconnected = cfg.connected === false;

    return {
      ok: true,
      status: {
        state: disconnected ? "not_connected" : probe.state,
        connected: disconnected ? false : probe.ok,
        phoneNumberId: cfg.phone_id,
        businessId: cfg.business_id ?? null,
        displayPhone: disconnected ? null : probe.displayPhone,
        qualityRating: disconnected ? null : probe.qualityRating,
        lastTestedAt: cfg.last_tested_at ?? null,
        lastTestOk: cfg.last_test_ok ?? null,
        errorMessage: disconnected ? null : probe.error,
      },
    };
  });

/* ------------------------------------------------------------------ */
/* Connect (save + validate in one step)                              */
/* ------------------------------------------------------------------ */

export const connectWhatsAppServer = createServerFn({ method: "POST" })
  .validator((input: ConnectWhatsAppInput) => input)
  .handler(async ({ data }): Promise<ConnectWhatsAppResult> => {
    const auth = await requireSchoolAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };

    if (!data.phoneNumberId?.trim()) return { ok: false, error: "Phone Number ID is required." };

    // When the token field is left blank, reuse the stored token — the user
    // is updating the Phone Number ID / Business ID without re-pasting it.
    const sb0 = svcClient();
    let accessToken = data.accessToken?.trim() ?? "";
    if (!accessToken) {
      const existing = await getConfig(sb0, data.schoolId).catch(() => null);
      accessToken = existing?.api_key ?? "";
      if (!accessToken) return { ok: false, error: "Access Token is required." };
    }

    // Validate against Meta API before saving
    const probe = await probePhoneNumber(accessToken, data.phoneNumberId.trim());

    if (!probe.ok) {
      return {
        ok: false,
        error: probe.error ?? "Could not validate credentials against the Meta WhatsApp API.",
      };
    }

    // Save to database
    const sb = svcClient();
    const { error } = await sb.from("whatsapp_config").upsert(
      {
        school_id: data.schoolId,
        provider: "meta_cloud",
        api_key: accessToken,
        phone_id: data.phoneNumberId.trim(),
        business_id: data.businessAccountId?.trim() || null,
        connected: true,
        last_tested_at: new Date().toISOString(),
        last_test_ok: true,
      },
      { onConflict: "school_id" },
    );

    if (error) return { ok: false, error: error.message };

    return { ok: true, displayPhone: probe.displayPhone };
  });

/* ------------------------------------------------------------------ */
/* Send a test message                                                */
/* ------------------------------------------------------------------ */

export const sendTestWhatsAppServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string; recipientPhone: string }) => input)
  .handler(async ({ data }): Promise<SendTestResult> => {
    const auth = await requireSchoolAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };

    const phone = normalizePhone(data.recipientPhone);
    if (!phone || phone.length < 10) {
      return { ok: false, error: "Enter a valid phone number (e.g. 0803 123 4567 or 2348031234567)." };
    }

    const sb = svcClient();
    const cfg = await getConfig(sb, data.schoolId).catch(() => null);
    if (!cfg?.api_key || !cfg?.phone_id || !cfg.connected) {
      return { ok: false, error: "WhatsApp is not connected. Connect your credentials first in WhatsApp Settings." };
    }

    const res = await fetch(`${META_API_BASE}/${cfg.phone_id}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.api_key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: phone,
        type: "text",
        text: {
          body: "✅ SchoolPay Lite WhatsApp Integration Test\n\nThis is a test message from your school's WhatsApp integration. If you received this, the connection is working correctly.",
        },
      }),
    });

    const json: any = await res.json().catch(() => ({}));

    if (!res.ok) {
      const errMsg = json?.error?.message ?? `WhatsApp API error (HTTP ${res.status})`;
      const errCode = json?.error?.code;
      // 131048 = "Recipient cannot be reached" (not opted in / 24h window)
      if (errCode === 131048 || errCode === 131030) {
        return {
          ok: false,
          error: "The recipient's phone number is not reachable. Ensure the number has an active WhatsApp account and has messaged your business number within the last 24 hours (Meta's free-form messaging window).",
        };
      }
      return { ok: false, error: errMsg };
    }

    const messageId = json?.messages?.[0]?.id;
    if (!messageId) return { ok: false, error: "Message sent but no confirmation ID returned." };

    // Update last_tested fields
    await sb.from("whatsapp_config")
      .update({ last_tested_at: new Date().toISOString(), last_test_ok: true })
      .eq("school_id", data.schoolId)
      .then(() => undefined, () => undefined);

    return { ok: true, messageId };
  });

/* ------------------------------------------------------------------ */
/* Disconnect                                                         */
/* ------------------------------------------------------------------ */

export const disconnectWhatsAppServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireSchoolAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };

    const sb = svcClient();
    const { error } = await sb.from("whatsapp_config")
      .update({ connected: false, last_test_ok: null })
      .eq("school_id", data.schoolId);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  });

/* ------------------------------------------------------------------ */
/* Internal: send a WhatsApp text message (used by other modules)    */
/* ------------------------------------------------------------------ */

export type SendResult = { ok: boolean; error: string | null; messageId?: string };

/**
 * Send a WhatsApp text message to a single recipient.
 * Used internally by the reminder engine, payment confirmation flow, etc.
 * NOT a server function — callable only from other server-side code.
 */
export async function sendWhatsAppMessage(
  sb: ReturnType<typeof svcClient>,
  schoolId: string,
  phone: string,
  message: string,
): Promise<SendResult> {
  const cfg = await getConfig(sb, schoolId).catch(() => null);
  if (!cfg?.api_key || !cfg?.phone_id || !cfg.connected) {
    return { ok: false, error: "WhatsApp not connected" };
  }

  const normalized = normalizePhone(phone);
  if (!normalized || normalized.length < 10) {
    return { ok: false, error: "Invalid phone number" };
  }

  try {
    const res = await fetch(`${META_API_BASE}/${cfg.phone_id}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.api_key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: normalized,
        type: "text",
        text: { body: message },
      }),
    });
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: json?.error?.message ?? `HTTP ${res.status}` };
    }
    return { ok: true, error: null, messageId: json?.messages?.[0]?.id };
  } catch (e: any) {
    return { ok: false, error: e?.message ?? "Network error" };
  }
}

/* ------------------------------------------------------------------ */
/* Send a school announcement to all parents via WhatsApp             */
/* ------------------------------------------------------------------ */

export const sendWhatsAppAnnouncementServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string; message: string }) => input)
  .handler(async ({ data }): Promise<AnnouncementResult> => {
    const auth = await requireSchoolAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };

    if (!data.message?.trim()) return { ok: false, error: "Message is required." };

    const sb = svcClient();

    // Check WhatsApp is connected
    const cfg = await getConfig(sb, data.schoolId).catch(() => null);
    if (!cfg?.connected || !cfg?.api_key) {
      return { ok: false, error: "WhatsApp is not connected. Connect it first in WhatsApp Settings." };
    }

    // Get school name
    const { data: school } = await sb.from("schools").select("name").eq("id", data.schoolId).maybeSingle();
    const schoolName = school?.name ?? "Your school";

    // Get all parent user IDs for this school
    const { data: parentRoles } = await sb
      .from("user_roles")
      .select("user_id")
      .eq("school_id", data.schoolId)
      .eq("role", "parent");
    const parentIds = (parentRoles ?? []).map((r: any) => r.user_id);

    if (parentIds.length === 0) {
      return { ok: false, error: "No parents found for this school." };
    }

    // Get parents with phone numbers
    const { data: parents } = await sb
      .from("profiles")
      .select("id,phone,full_name")
      .in("id", parentIds)
      .not("phone", "is", null);

    const parentList = parents ?? [];
    if (parentList.length === 0) {
      return { ok: false, error: "No parents with phone numbers found." };
    }

    const fullMessage = `📢 ${schoolName}\n\n${data.message.trim()}`;

    let sent = 0;
    let failed = 0;

    for (const parent of parentList) {
      const result = await sendWhatsAppMessage(sb, data.schoolId, parent.phone, fullMessage);
      if (result.ok) sent++;
      else failed++;
    }

    return { ok: true, sent, failed };
  });
