/**
 * Reminder engine — sends fee-payment reminders to parents through the
 * channels that are actually configured and connected.
 *
 * Fallback priority: WhatsApp → SMS → Email.
 * Only channels whose `connected` flag is true (i.e. a real test passed)
 * are used — the engine never silently pretends a message was sent.
 *
 * Each send records success/failure in `reminder_log` (best-effort; the
 * table may not exist pre-migration). Duplicate sends for the same
 * pupil + day are skipped.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireSchoolAdmin } from "./auth-guard.server";

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

function isMissingTable(err: any): boolean {
  const m = (err?.message ?? "").toString();
  return /Could not find the table|relation .* does not exist|PGRST205/i.test(m);
}

type ChannelStatus = { connected: boolean };

async function getChannels(sb: ReturnType<typeof svcClient>, schoolId: string) {
  const [sms, email, wa] = await Promise.all([
    sb.from("sms_config").select("connected,api_key,base_url,sender_id").eq("school_id", schoolId).maybeSingle(),
    sb.from("email_config").select("connected,smtp_host,smtp_port,smtp_user,smtp_password,from_address").eq("school_id", schoolId).maybeSingle(),
    sb.from("whatsapp_config").select("connected,api_key,phone_id").eq("school_id", schoolId).maybeSingle(),
  ]);
  return {
    sms: (sms.data as any) ?? null,
    email: (email.data as any) ?? null,
    whatsapp: (wa.data as any) ?? null,
  };
}

async function logReminder(
  sb: ReturnType<typeof svcClient>,
  schoolId: string,
  pupilId: string | null,
  channel: string,
  success: boolean,
  error: string | null,
) {
  // Best-effort — table may not exist pre-migration
  await sb.from("reminder_log").insert({
    school_id: schoolId,
    pupil_id: pupilId,
    channel,
    success,
    error,
    sent_at: new Date().toISOString(),
  }).then(() => undefined, () => undefined);
}

async function alreadySentToday(
  sb: ReturnType<typeof svcClient>,
  schoolId: string,
  pupilId: string,
): Promise<boolean> {
  const today = new Date().toISOString().slice(0, 10);
  const { data } = await sb
    .from("reminder_log")
    .select("id")
    .eq("school_id", schoolId)
    .eq("pupil_id", pupilId)
    .eq("success", true)
    .gte("sent_at", today)
    .limit(1);
  return (data?.length ?? 0) > 0;
}

async function sendSms(cfg: any, phone: string, message: string): Promise<{ ok: boolean; error: string | null }> {
  if (!cfg?.api_key || !cfg?.base_url) return { ok: false, error: "SMS not configured" };
  try {
    const res = await fetch(`${cfg.base_url}/sms/send`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.api_key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ to: phone, from: cfg.sender_id ?? "SCHLPAY", sms: message }),
    });
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok && !json?.status) return { ok: false, error: json?.message ?? `HTTP ${res.status}` };
    return { ok: true, error: null };
  } catch (e: any) {
    return { ok: false, error: e?.message ?? "Network error" };
  }
}

async function sendEmail(cfg: any, to: string, subject: string, body: string): Promise<{ ok: boolean; error: string | null }> {
  if (!cfg?.smtp_host || !cfg?.smtp_user || !cfg?.smtp_password) return { ok: false, error: "Email not configured" };
  try {
    const nodemailer = await import("nodemailer");
    const transporter = nodemailer.createTransport({
      host: cfg.smtp_host,
      port: Number(cfg.smtp_port) || 587,
      secure: Number(cfg.smtp_port) === 465,
      auth: { user: cfg.smtp_user, pass: cfg.smtp_password },
    });
    await transporter.sendMail({
      from: cfg.from_address || cfg.smtp_user,
      to,
      subject,
      text: body,
    });
    return { ok: true, error: null };
  } catch (e: any) {
    return { ok: false, error: e?.message ?? "SMTP error" };
  }
}

async function sendWhatsapp(cfg: any, phone: string, message: string): Promise<{ ok: boolean; error: string | null }> {
  if (!cfg?.api_key || !cfg?.phone_id) return { ok: false, error: "WhatsApp not configured" };
  try {
    const res = await fetch(`https://graph.facebook.com/v18.0/${cfg.phone_id}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.api_key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: phone,
        type: "text",
        text: { body: message },
      }),
    });
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: json?.error?.message ?? `HTTP ${res.status}` };
    return { ok: true, error: null };
  } catch (e: any) {
    return { ok: false, error: e?.message ?? "Network error" };
  }
}

export type SendReminderResult =
  | { ok: true; sent: number; failed: number; channel: string }
  | { ok: false; error: string };

/**
 * Send fee-payment reminders to parents of pupils with unpaid invoices.
 * Uses only connected channels. Fallback priority: WhatsApp → SMS → Email.
 */
export const sendFeeRemindersServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string }) => input)
  .handler(async ({ data }): Promise<SendReminderResult> => {
    const auth = await requireSchoolAdmin(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };

    const sb = svcClient();
    const channels = await getChannels(sb, data.schoolId);

    // Determine the best available channel
    let channel: "whatsapp" | "sms" | "email" | null = null;
    if (channels.whatsapp?.connected) channel = "whatsapp";
    else if (channels.sms?.connected) channel = "sms";
    else if (channels.email?.connected) channel = "email";

    if (!channel) {
      return { ok: false, error: "No communication channel is connected. Configure and test SMS, Email, or WhatsApp in Communication Settings first." };
    }

    // Get the school name
    const { data: school } = await sb
      .from("schools")
      .select("name")
      .eq("id", data.schoolId)
      .maybeSingle();
    const schoolName = school?.name ?? "Your school";

    // Get unpaid invoices with pupil + parent info
    const { data: invoices, error: invErr } = await sb
      .from("invoices")
      .select("id,pupil_id,total_kobo,paid_kobo,status,pupils(id,first_name,last_name,admission_no,parent_id)")
      .eq("school_id", data.schoolId)
      .in("status", ["unpaid", "part_paid"]);

    if (invErr && !isMissingTable(invErr)) return { ok: false, error: invErr.message };
    if (!invoices || invoices.length === 0) {
      return { ok: true, sent: 0, failed: 0, channel };
    }

    // Get parent contact info for each unique parent
    const parentIds = [...new Set(
      invoices
        .map((inv: any) => inv.pupils?.parent_id)
        .filter(Boolean),
    )];

    let parents: any[] = [];
    if (parentIds.length > 0) {
      const { data: parentData } = await sb
        .from("profiles")
        .select("id,full_name,phone,email")
        .in("id", parentIds);
      parents = parentData ?? [];
    }
    const parentMap = new Map(parents.map((p) => [p.id, p]));

    let sent = 0;
    let failed = 0;

    for (const inv of invoices as any[]) {
      const pupil = inv.pupils;
      if (!pupil) continue;

      const parentId = pupil.parent_id;
      const parent = parentId ? parentMap.get(parentId) : null;
      const pupilName = [pupil.first_name, pupil.last_name].filter(Boolean).join(" ") || "your child";
      const balanceKobo = (inv.total_kobo ?? 0) - (inv.paid_kobo ?? 0);
      const balanceNaira = Math.ceil(balanceKobo / 100);

      // Skip if already sent today
      if (await alreadySentToday(sb, data.schoolId, pupil.id)) continue;

      const message = `Dear parent, ${pupilName}'s school fee balance of ₦${balanceNaira.toLocaleString()} is outstanding. Please pay via SchoolPay Lite. — ${schoolName}`;

      let result: { ok: boolean; error: string | null };

      if (channel === "whatsapp" && parent?.phone) {
        result = await sendWhatsapp(channels.whatsapp, parent.phone, message);
      } else if (channel === "sms" && parent?.phone) {
        result = await sendSms(channels.sms, parent.phone, message);
      } else if (channel === "email" && parent?.email) {
        result = await sendEmail(channels.email, parent.email, `Fee reminder — ${schoolName}`, message);
      } else {
        // No contact info for this channel — log and skip
        await logReminder(sb, data.schoolId, pupil.id, channel, false, "No contact info for this channel");
        failed++;
        continue;
      }

      await logReminder(sb, data.schoolId, pupil.id, channel, result.ok, result.error);
      if (result.ok) sent++;
      else failed++;
    }

    return { ok: true, sent, failed, channel };
  });

/**
 * Get the current channel availability + counts of unpaid invoices.
 * Used by the reminders UI to show real status.
 */
export const getReminderStatusServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string }) => input)
  .handler(async ({ data }): Promise<{
    ok: true;
    channels: { sms: boolean; email: boolean; whatsapp: boolean };
    unpaidCount: number;
  } | { ok: false; error: string }> => {
    const sb = svcClient();
    const channels = await getChannels(sb, data.schoolId);

    const { count, error } = await sb
      .from("invoices")
      .select("id", { count: "exact", head: true })
      .eq("school_id", data.schoolId)
      .in("status", ["unpaid", "part_paid"]);

    return {
      ok: true,
      channels: {
        sms: !!channels.sms?.connected,
        email: !!channels.email?.connected,
        whatsapp: !!channels.whatsapp?.connected,
      },
      unpaidCount: error ? 0 : (count ?? 0),
    };
  });
