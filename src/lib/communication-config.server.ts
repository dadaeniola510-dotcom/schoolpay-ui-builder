/**
 * Communication-channel configuration (SMS / Email / WhatsApp).
 *
 * Secrets (API keys, SMTP passwords) live ONLY on the server, stored in the
 * sms_config / email_config / whatsapp_config tables (migration 0002). The
 * browser receives masked values and a boolean `connected` flag — it never
 * sees a raw secret, and a channel is only ever reported "connected" after a
 * real test succeeded.
 *
 * Pre-migration (tables absent) every get returns "not configured" and every
 * save reports that migration 0002 is required — no fake success.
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

function rawRole(role: string): string {
  return role === "finance_staff" ? "finance" : role;
}

/** School staff authorised to configure comms: principal, owner, finance. */
async function requireCommsAdmin(schoolId: string) {
  const auth = await requireAuth();
  if (!auth.ok) return auth;
  if (!auth.user.schoolId || auth.user.schoolId !== schoolId) {
    return { ok: false as const, error: "You do not have access to this school." };
  }
  const role = rawRole(auth.user.role);
  if (!["principal", "owner", "finance"].includes(role)) {
    return { ok: false as const, error: "You are not authorised to manage communication settings." };
  }
  return auth;
}

function maskSecret(v: string | null | undefined): string | null {
  if (!v) return null;
  if (v.length <= 6) return "•".repeat(v.length);
  return v.slice(0, 3) + "•".repeat(Math.max(4, v.length - 6)) + v.slice(-3);
}

/**
 * The save forms leave the secret field blank to keep a stored secret
 * ("enter new to replace"). When blank, the previously stored secret is
 * preserved instead of being overwritten with null — otherwise updating a
 * non-secret field (e.g. Phone Number ID) would silently destroy the saved
 * credentials.
 */
async function preservedSecret(
  sb: ReturnType<typeof svcClient>,
  table: "sms_config" | "email_config" | "whatsapp_config",
  column: "api_key" | "smtp_password",
  schoolId: string,
): Promise<string> {
  const { data: row } = await sb.from(table).select(column).eq("school_id", schoolId).maybeSingle();
  return (row as Record<string, string> | null)?.[column] ?? "";
}

function isMissingTable(err: any): boolean {
  const m = (err?.message ?? "").toString();
  return /Could not find the table|relation .* does not exist|PGRST205/i.test(m);
}

/* ============================ SMS ============================ */

export type SmsConfigView = {
  provider: string | null;
  apiKeyMasked: string | null;
  senderId: string | null;
  baseUrl: string | null;
  connected: boolean;
  lastTestedAt: string | null;
  lastTestOk: boolean | null;
};

export const getSmsConfigServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true; config: SmsConfigView } | { ok: false; error: string }> => {
    const auth = await requireCommsAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();
    const { data: row, error } = await sb.from("sms_config").select("*").eq("school_id", data.schoolId).maybeSingle();
    if (error && !isMissingTable(error)) return { ok: false, error: error.message };
    return {
      ok: true,
      config: {
        provider: row?.provider ?? null,
        apiKeyMasked: maskSecret(row?.api_key),
        senderId: row?.sender_id ?? null,
        baseUrl: row?.base_url ?? null,
        connected: row?.connected ?? false,
        lastTestedAt: row?.last_tested_at ?? null,
        lastTestOk: row?.last_test_ok ?? null,
      },
    };
  });

export const saveSmsConfigServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string; provider: string; apiKey: string; senderId: string; baseUrl: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireCommsAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();
    const apiKey = data.apiKey || await preservedSecret(sb, "sms_config", "api_key", data.schoolId);
    const { error } = await sb.from("sms_config").upsert(
      {
        school_id: data.schoolId,
        provider: data.provider || null,
        api_key: apiKey || null,
        sender_id: data.senderId || null,
        base_url: data.baseUrl || null,
      },
      { onConflict: "school_id" },
    );
    if (error) return isMissingTable(error) ? { ok: false, error: "SMS configuration requires migration 0002 to be applied." } : { ok: false, error: error.message };
    return { ok: true };
  });

export const testSmsConnectionServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true; connected: boolean } | { ok: false; error: string }> => {
    const auth = await requireCommsAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();
    const { data: row } = await sb.from("sms_config").select("api_key,base_url,sender_id").eq("school_id", data.schoolId).maybeSingle();
    if (!row?.api_key || !row?.base_url) {
      await markTest(sb, "sms_config", data.schoolId, false);
      return { ok: false, error: "SMS provider not configured. Enter an API key and base URL, then save." };
    }
    // Real reachability check against the configured provider endpoint.
    try {
      const res = await fetch(row.base_url, { method: "GET", headers: { Authorization: `Bearer ${row.api_key}` } });
      const ok = res.status < 500;
      await markTest(sb, "sms_config", data.schoolId, ok);
      return ok ? { ok: true, connected: true } : { ok: false, error: `Provider responded with HTTP ${res.status}.` };
    } catch (e: any) {
      await markTest(sb, "sms_config", data.schoolId, false);
      return { ok: false, error: `Could not reach the SMS provider: ${e?.message ?? e}` };
    }
  });

/** Clear SMS configuration (removes stored secrets). */
export const clearSmsConfigServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireCommsAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();
    const { error } = await sb.from("sms_config")
      .update({ provider: null, api_key: null, sender_id: null, base_url: null, connected: false, last_test_ok: null })
      .eq("school_id", data.schoolId);
    if (error) return isMissingTable(error) ? { ok: false, error: "SMS configuration requires migration 0002 to be applied." } : { ok: false, error: error.message };
    return { ok: true };
  });

/* ============================ EMAIL ============================ */

export type EmailConfigView = {
  provider: string | null;
  smtpHost: string | null;
  smtpPort: number | null;
  smtpUser: string | null;
  passwordMasked: string | null;
  fromAddress: string | null;
  fromName: string | null;
  secure: boolean | null;
  connected: boolean;
  lastTestedAt: string | null;
  lastTestOk: boolean | null;
};

export const getEmailConfigServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true; config: EmailConfigView } | { ok: false; error: string }> => {
    const auth = await requireCommsAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();
    const { data: row, error } = await sb.from("email_config").select("*").eq("school_id", data.schoolId).maybeSingle();
    if (error && !isMissingTable(error)) return { ok: false, error: error.message };
    return {
      ok: true,
      config: {
        provider: row?.provider ?? null,
        smtpHost: row?.smtp_host ?? null,
        smtpPort: row?.smtp_port ?? null,
        smtpUser: row?.smtp_user ?? null,
        passwordMasked: maskSecret(row?.smtp_password),
        fromAddress: row?.from_address ?? null,
        fromName: row?.from_name ?? null,
        secure: row?.secure ?? null,
        connected: row?.connected ?? false,
        lastTestedAt: row?.last_tested_at ?? null,
        lastTestOk: row?.last_test_ok ?? null,
      },
    };
  });

export const saveEmailConfigServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string; provider: string; smtpHost: string; smtpPort: number; smtpUser: string; smtpPassword: string; fromAddress: string; fromName?: string; secure?: boolean }) => input)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireCommsAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();
    const smtpPassword = data.smtpPassword || await preservedSecret(sb, "email_config", "smtp_password", data.schoolId);
    const { error } = await sb.from("email_config").upsert(
      {
        school_id: data.schoolId,
        provider: data.provider || null,
        smtp_host: data.smtpHost || null,
        smtp_port: data.smtpPort || 587,
        smtp_user: data.smtpUser || null,
        smtp_password: smtpPassword || null,
        from_address: data.fromAddress || null,
      },
      { onConflict: "school_id" },
    );
    if (error) return isMissingTable(error) ? { ok: false, error: "Email configuration requires migration 0002 to be applied." } : { ok: false, error: error.message };
    return { ok: true };
  });

export const testEmailConnectionServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true; connected: boolean } | { ok: false; error: string }> => {
    const auth = await requireCommsAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();
    const { data: row } = await sb.from("email_config").select("smtp_host,smtp_port,smtp_user,smtp_password,secure").eq("school_id", data.schoolId).maybeSingle();
    if (!row?.smtp_host || !row?.smtp_user || !row?.smtp_password) {
      await markTest(sb, "email_config", data.schoolId, false);
      return { ok: false, error: "Email provider not configured. Enter SMTP host, user and password, then save." };
    }
    try {
      const nodemailer = await import("nodemailer");
      const transporter = nodemailer.createTransport({
        host: row.smtp_host,
        port: Number(row.smtp_port) || 587,
        secure: row.secure ?? (Number(row.smtp_port) === 465),
        auth: { user: row.smtp_user, pass: row.smtp_password },
      });
      await transporter.verify(); // real SMTP login/connection test
      await markTest(sb, "email_config", data.schoolId, true);
      return { ok: true, connected: true };
    } catch (e: any) {
      await markTest(sb, "email_config", data.schoolId, false);
      return { ok: false, error: `Email connection failed: ${e?.message ?? e}` };
    }
  });

export const sendTestEmailServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string; to: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireCommsAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();
    const { data: row } = await sb.from("email_config").select("smtp_host,smtp_port,smtp_user,smtp_password,from_address").eq("school_id", data.schoolId).maybeSingle();
    if (!row?.smtp_host || !row?.smtp_user || !row?.smtp_password) return { ok: false, error: "Email provider not configured." };
    try {
      const nodemailer = await import("nodemailer");
      const transporter = nodemailer.createTransport({
        host: row.smtp_host,
        port: Number(row.smtp_port) || 587,
        secure: Number(row.smtp_port) === 465,
        auth: { user: row.smtp_user, pass: row.smtp_password },
      });
      await transporter.sendMail({
        from: row.from_address || row.smtp_user,
        to: data.to,
        subject: "SchoolPay Lite — test email",
        text: "This is a test email from SchoolPay Lite. Your email configuration is working.",
      });
      return { ok: true };
    } catch (e: any) {
      return { ok: false, error: `Could not send test email: ${e?.message ?? e}` };
    }
  });

/** Clear email configuration (removes stored secrets). */
export const clearEmailConfigServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireCommsAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();
    const { error } = await sb.from("email_config")
      .update({
        provider: null, smtp_host: null, smtp_port: null, smtp_user: null,
        smtp_password: null, from_address: null, from_name: null, secure: null,
        connected: false, last_test_ok: null,
      })
      .eq("school_id", data.schoolId);
    if (error) return isMissingTable(error) ? { ok: false, error: "Email configuration requires migration 0002 to be applied." } : { ok: false, error: error.message };
    return { ok: true };
  });

/* ============================ WHATSAPP ============================ */

export type WhatsappConfigView = {
  provider: string | null;
  apiKeyMasked: string | null;
  phoneId: string | null;
  businessId: string | null;
  connected: boolean;
  lastTestedAt: string | null;
  lastTestOk: boolean | null;
};

export const getWhatsappConfigServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true; config: WhatsappConfigView } | { ok: false; error: string }> => {
    const auth = await requireCommsAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();
    const { data: row, error } = await sb.from("whatsapp_config").select("*").eq("school_id", data.schoolId).maybeSingle();
    if (error && !isMissingTable(error)) return { ok: false, error: error.message };
    return {
      ok: true,
      config: {
        provider: row?.provider ?? null,
        apiKeyMasked: maskSecret(row?.api_key),
        phoneId: row?.phone_id ?? null,
        businessId: row?.business_id ?? null,
        connected: row?.connected ?? false,
        lastTestedAt: row?.last_tested_at ?? null,
        lastTestOk: row?.last_test_ok ?? null,
      },
    };
  });

export const saveWhatsappConfigServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string; provider: string; apiKey: string; phoneId: string; businessId: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireCommsAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();
    const apiKey = data.apiKey || await preservedSecret(sb, "whatsapp_config", "api_key", data.schoolId);
    const { error } = await sb.from("whatsapp_config").upsert(
      {
        school_id: data.schoolId,
        provider: data.provider || null,
        api_key: apiKey || null,
        phone_id: data.phoneId || null,
        business_id: data.businessId || null,
      },
      { onConflict: "school_id" },
    );
    if (error) return isMissingTable(error) ? { ok: false, error: "WhatsApp configuration requires migration 0002 to be applied." } : { ok: false, error: error.message };
    return { ok: true };
  });

export const testWhatsappConnectionServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true; connected: boolean } | { ok: false; error: string }> => {
    const auth = await requireCommsAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();
    const { data: row } = await sb.from("whatsapp_config").select("api_key,phone_id,provider").eq("school_id", data.schoolId).maybeSingle();
    if (!row?.api_key || !row?.phone_id) {
      await markTest(sb, "whatsapp_config", data.schoolId, false);
      return { ok: false, error: "WhatsApp provider not configured. Enter an API key and Phone Number ID, then save." };
    }
    // WhatsApp Cloud API (Meta) profile lookup — a real authenticated call.
    try {
      const res = await fetch(`https://graph.facebook.com/v18.0/${row.phone_id}`, {
        headers: { Authorization: `Bearer ${row.api_key}` },
      });
      const ok = res.ok;
      await markTest(sb, "whatsapp_config", data.schoolId, ok);
      if (!ok) {
        const j: any = await res.json().catch(() => ({}));
        return { ok: false, error: j?.error?.message ?? `WhatsApp API responded with HTTP ${res.status}.` };
      }
      return { ok: true, connected: true };
    } catch (e: any) {
      await markTest(sb, "whatsapp_config", data.schoolId, false);
      return { ok: false, error: `Could not reach WhatsApp provider: ${e?.message ?? e}` };
    }
  });

/** Clear WhatsApp configuration (removes stored secrets). */
export const clearWhatsappConfigServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireCommsAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();
    const { error } = await sb.from("whatsapp_config")
      .update({ provider: null, api_key: null, phone_id: null, business_id: null, connected: false, last_test_ok: null })
      .eq("school_id", data.schoolId);
    if (error) return isMissingTable(error) ? { ok: false, error: "WhatsApp configuration requires migration 0002 to be applied." } : { ok: false, error: error.message };
    return { ok: true };
  });

/* ============================ helpers ============================ */

async function markTest(sb: ReturnType<typeof svcClient>, table: string, schoolId: string, ok: boolean) {
  await sb.from(table).upsert(
    { school_id: schoolId, last_tested_at: new Date().toISOString(), last_test_ok: ok, connected: ok },
    { onConflict: "school_id" },
  ).then(() => undefined, () => undefined);
}

/**
 * Channel-availability snapshot used by the reminder engine. Only channels
 * whose `connected` flag is true (i.e. a real test passed) are returned as
 * available — the engine never sends through an unconfigured channel.
 */
export const getAvailableChannelsServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true; channels: { sms: boolean; email: boolean; whatsapp: boolean } }> => {
    const auth = await requireAuth();
    if (!auth.ok || auth.user.schoolId !== data.schoolId) {
      throw new Error("Not allowed.");
    }
    const sb = svcClient();
    const [sms, email, wa] = await Promise.all([
      sb.from("sms_config").select("connected").eq("school_id", data.schoolId).maybeSingle(),
      sb.from("email_config").select("connected").eq("school_id", data.schoolId).maybeSingle(),
      sb.from("whatsapp_config").select("connected").eq("school_id", data.schoolId).maybeSingle(),
    ]);
    return {
      ok: true,
      channels: {
        sms: !!sms.data?.connected,
        email: !!email.data?.connected,
        whatsapp: !!wa.data?.connected,
      },
    };
  });
