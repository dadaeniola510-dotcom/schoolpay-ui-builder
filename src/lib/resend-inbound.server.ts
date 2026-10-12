/**
 * Resend Inbound Email webhook handler (server-only).
 *
 * Receives `email.received` events from Resend, verifies the webhook
 * signature, fetches the full email content + attachments via the Resend
 * receiving API, forwards a readable copy to a configured Gmail inbox via
 * the Resend sending API, and records the message for future processing.
 *
 * Idempotency is enforced via the `inbound_emails` Supabase table — duplicate
 * webhook deliveries (Resend retries) do not cause duplicate forwards.
 *
 * Env vars (server-only):
 *   RESEND_API_KEY         — Resend API key (sending + receiving API calls)
 *   RESEND_WEBHOOK_SECRET  — Webhook signing secret (from Resend dashboard)
 *   RESEND_FROM_EMAIL      — Verified sender address for the forwarded copy
 *   INBOUND_FORWARD_TO     — Destination inbox (e.g. schoolpaylite@gmail.com)
 */
import { Resend } from "resend";
import type {
  WebhookEventPayload,
  GetReceivingEmailResponseSuccess,
  ListAttachmentsResponseSuccess,
} from "resend";
import { createClient } from "@supabase/supabase-js";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

/** Subset of the Supabase client used by this module (for testability). */
export interface InboundSupabaseClient {
  from(table: string): {
    insert(row: Record<string, unknown>): Promise<{ error: { code?: string; message?: string } | null }>;
    update(fields: Record<string, unknown>): {
      eq(column: string, value: string): Promise<{ error: { message?: string } | null }>;
    };
    select(columns: string): {
      eq(column: string, value: string): {
        maybeSingle(): Promise<{ data: { status?: string } | null }>;
      };
    };
  };
}

/** Subset of the Resend client used by this module (for testability). */
export interface InboundResendClient {
  emails: {
    receiving: {
      get(id: string): Promise<{ data: GetReceivingEmailResponseSuccess | null; error: { message?: string } | null }>;
      attachments: {
        list(opts: { emailId: string }): Promise<{ data: ListAttachmentsResponseSuccess | null; error: { message?: string } | null }>;
      };
    };
    send(payload: Record<string, unknown>): Promise<{ data: { id: string } | null; error: { message?: string } | null }>;
  };
}

export interface InboundDeps {
  resend: InboundResendClient;
  sb: InboundSupabaseClient;
  forwardTo: string | undefined;
  fromEmail: string;
}

export type ProcessResult = {
  status: number;
  body: Record<string, unknown>;
};

/* ------------------------------------------------------------------ */
/* Supabase client                                                     */
/* ------------------------------------------------------------------ */

function svcClient(): InboundSupabaseClient {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } }) as unknown as InboundSupabaseClient;
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

/** Escape untrusted text for safe inclusion inside HTML. */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/** Extract the bare email address from a "Name <addr>" string. */
function extractEmailAddress(from: string): string {
  const match = from.match(/<([^>]+)>/);
  return match?.[1] ?? from.trim();
}

/** Maximum total attachment size to forward (35 MB, leaving room for the body). */
const MAX_ATTACHMENT_BYTES = 35 * 1024 * 1024;

/**
 * Download attachments from the Resend receiving API and base64-encode them
 * for inclusion in the forwarded email via `emails.send()`.
 * Skips the entire set if the total size exceeds the limit.
 */
async function downloadAttachments(
  resend: InboundResendClient,
  emailId: string,
): Promise<{ attachments: { filename: string; content: string; content_type: string }[] | null; skipped: boolean }> {
  const { data: attachmentsData, error: attachmentsError } =
    await resend.emails.receiving.attachments.list({ emailId });

  if (attachmentsError || !attachmentsData?.data) {
    if (attachmentsError) {
      console.warn("[resend-inbound] Could not list attachments:", attachmentsError.message);
    }
    return { attachments: null, skipped: false };
  }

  const list = attachmentsData.data;
  if (!list || list.length === 0) {
    return { attachments: [], skipped: false };
  }

  const totalSize = list.reduce((sum, a) => sum + (a.size ?? 0), 0);
  if (totalSize > MAX_ATTACHMENT_BYTES) {
    console.warn(
      `[resend-inbound] Attachments total ${(totalSize / 1024 / 1024).toFixed(1)} MB exceeds limit — skipping attachments for email ${emailId}`,
    );
    return { attachments: null, skipped: true };
  }

  const attachments: { filename: string; content: string; content_type: string }[] = [];
  for (const att of list) {
    try {
      const res = await fetch(att.download_url);
      if (!res.ok) {
        console.warn(`[resend-inbound] Failed to download attachment ${att.id}: HTTP ${res.status}`);
        continue;
      }
      const buffer = Buffer.from(await res.arrayBuffer());
      attachments.push({
        filename: att.filename ?? att.id,
        content: buffer.toString("base64"),
        content_type: att.content_type ?? "application/octet-stream",
      });
    } catch (err) {
      console.warn(`[resend-inbound] Error downloading attachment ${att.id}:`, err);
    }
  }

  return { attachments, skipped: false };
}

/**
 * Build the forwarded email's HTML body: a header block with the original
 * sender/recipient/subject/date, followed by the original HTML content.
 */
function buildForwardedHtml(email: GetReceivingEmailResponseSuccess): string {
  const header = [
    `<div style="font-family:Inter,system-ui,sans-serif;padding:12px 16px;background:#f8f9fa;border:1px solid #e0e0e0;border-radius:8px;margin-bottom:16px;font-size:14px;color:#333;">`,
    `<p style="margin:4px 0;"><strong>From:</strong> ${escapeHtml(email.from)}</p>`,
    `<p style="margin:4px 0;"><strong>To:</strong> ${escapeHtml(email.to.join(", "))}</p>`,
    email.cc && email.cc.length > 0 ? `<p style="margin:4px 0;"><strong>Cc:</strong> ${escapeHtml(email.cc.join(", "))}</p>` : "",
    `<p style="margin:4px 0;"><strong>Subject:</strong> ${escapeHtml(email.subject)}</p>`,
    `<p style="margin:4px 0;"><strong>Date:</strong> ${escapeHtml(email.created_at)}</p>`,
    `</div>`,
    `<hr style="border:none;border-top:1px solid #e0e0e0;margin:16px 0;">`,
  ].filter(Boolean).join("\n");

  const body = email.html ?? `<pre>${escapeHtml(email.text ?? "")}</pre>`;
  return `<div style="font-family:Inter,system-ui,sans-serif;max-width:680px;margin:0 auto;">${header}${body}</div>`;
}

function buildForwardedText(email: GetReceivingEmailResponseSuccess): string {
  const header = [
    `---------- Forwarded message ----------`,
    `From: ${email.from}`,
    `To: ${email.to.join(", ")}`,
    ...(email.cc && email.cc.length > 0 ? [`Cc: ${email.cc.join(", ")}`] : []),
    `Subject: ${email.subject}`,
    `Date: ${email.created_at}`,
    ``,
  ].join("\n");

  return `${header}${email.text ?? ""}`;
}

/* ------------------------------------------------------------------ */
/* Integration point for future processing                             */
/* ------------------------------------------------------------------ */

/**
 * Integration point for SchoolPayLite's email-processing logic.
 *
 * Currently records a minimal audit entry and logs. Future support-ticket
 * creation, auto-reply, or payment-instruction parsing should be added here.
 * This function must NOT modify student payment records or perform any
 * destructive action — it is a read-only integration point.
 */
async function processInboundEmail(
  sb: InboundSupabaseClient,
  emailId: string,
  email: GetReceivingEmailResponseSuccess,
): Promise<void> {
  // Update the inbound_emails record with a summary of the content.
  await sb
    .from("inbound_emails")
    .update({
      meta: {
        has_html: !!email.html,
        has_text: !!email.text,
        attachment_count: email.attachments?.length ?? 0,
        headers: email.headers ? Object.keys(email.headers).length : 0,
      },
    })
    .eq("email_id", emailId)
    .then(() => undefined, (e: unknown) => {
      console.warn("[resend-inbound] Failed to update inbound_emails meta:", e);
    });

  console.log(
    `[resend-inbound] Processed inbound email ${emailId} from ${email.from} — subject: "${email.subject}", ${email.attachments?.length ?? 0} attachment(s)`,
  );
}

/* ------------------------------------------------------------------ */
/* Core processing function (testable)                                 */
/* ------------------------------------------------------------------ */

/**
 * Process a verified `email.received` webhook event.
 *
 * Steps: idempotency check → fetch content → forward → process → mark done.
 * Returns a ProcessResult with the HTTP status and body for the webhook response.
 */
export async function processInboundEvent(
  event: WebhookEventPayload,
  deps: InboundDeps,
): Promise<ProcessResult> {
  if (event.type !== "email.received") {
    return { status: 200, body: { message: "Event type not processed", type: event.type } };
  }

  const data = event.data;
  const emailId: string | undefined = data.email_id;
  if (!emailId) {
    console.error("[resend-inbound] Webhook event missing email_id");
    return { status: 400, body: { error: "Missing email_id" } };
  }

  const fromAddr = data.from ?? "";
  const fromEmailAddr = extractEmailAddress(fromAddr);

  // Loop prevention: skip emails sent from our own forwarding sender address.
  if (deps.fromEmail && fromEmailAddr === extractEmailAddress(deps.fromEmail)) {
    console.log(`[resend-inbound] Skipping self-forwarded email from ${fromAddr} (loop prevention)`);
    return { status: 200, body: { message: "Skipped (self-forward loop prevention)" } };
  }

  // Idempotency: try to insert. If the email_id already exists, check status.
  const { error: insertError } = await deps.sb.from("inbound_emails").insert({
    email_id: emailId,
    message_id: data.message_id ?? null,
    from_email: fromAddr,
    to_emails: data.to ?? [],
    subject: data.subject ?? "",
    received_at: data.created_at ?? new Date().toISOString(),
    status: "received",
  });

  if (insertError) {
    // PostgreSQL unique constraint violation code
    if (insertError.code === "23505") {
      // Duplicate webhook — check if already fully processed.
      const { data: existing } = await deps.sb
        .from("inbound_emails")
        .select("status")
        .eq("email_id", emailId)
        .maybeSingle();

      if (existing?.status === "processed") {
        return { status: 200, body: { message: "Already processed", email_id: emailId } };
      }
      // Status is 'received' or 'failed' — re-attempt (Resend retry).
      console.log(`[resend-inbound] Retrying email ${emailId} (previous status: ${existing?.status ?? "unknown"})`);
    } else {
      // Table might not exist yet (migration not applied) — proceed without idempotency.
      console.warn("[resend-inbound] Idempotency table unavailable, proceeding without dedup:", insertError.message);
    }
  }

  // Fetch the full email content via the Resend receiving API.
  const { data: email, error: emailError } = await deps.resend.emails.receiving.get(emailId);
  if (emailError || !email) {
    const msg = emailError?.message ?? "Unknown error";
    console.error(`[resend-inbound] Failed to fetch email ${emailId}:`, msg);
    await deps.sb.from("inbound_emails").update({ status: "failed", error: `fetch: ${msg}` }).eq("email_id", emailId)
      .then(() => undefined, () => undefined);
    // 500 → Resend retries the webhook.
    return { status: 500, body: { error: "Failed to fetch email content" } };
  }

  // Forward a readable copy to the configured destination inbox.
  if (deps.forwardTo) {
    try {
      const { attachments, skipped } = await downloadAttachments(deps.resend, emailId);

      const sendPayload: Record<string, unknown> = {
        from: deps.fromEmail,
        to: deps.forwardTo,
        subject: `Fwd: ${email.subject}`,
        html: buildForwardedHtml(email),
        text: buildForwardedText(email),
      };
      if (attachments && attachments.length > 0) {
        sendPayload["attachments"] = attachments;
      }

      const { error: sendError } = await deps.resend.emails.send(sendPayload);
      if (sendError) {
        throw new Error(sendError.message);
      }

      await deps.sb.from("inbound_emails").update({ forwarded_at: new Date().toISOString() }).eq("email_id", emailId)
        .then(() => undefined, () => undefined);
      console.log(`[resend-inbound] Forwarded email ${emailId} to ${deps.forwardTo}${skipped ? " (attachments skipped — too large)" : ""}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[resend-inbound] Failed to forward email ${emailId}:`, msg);
      await deps.sb.from("inbound_emails").update({ status: "failed", error: `forward: ${msg}` }).eq("email_id", emailId)
        .then(() => undefined, () => undefined);
      return { status: 500, body: { error: "Forwarding failed" } };
    }
  }

  // Integration point for future processing.
  await processInboundEmail(deps.sb, emailId, email);

  // Mark as fully processed.
  await deps.sb.from("inbound_emails").update({ status: "processed", processed_at: new Date().toISOString() }).eq("email_id", emailId)
    .then(() => undefined, () => undefined);

  return { status: 200, body: { message: "Processed", email_id: emailId } };
}

/* ------------------------------------------------------------------ */
/* HTTP handler (mounted in server.ts)                                 */
/* ------------------------------------------------------------------ */

/**
 * Webhook endpoint for Resend inbound email events.
 * Mounted at `POST /api/webhooks/resend/inbound` in `src/server.ts`.
 */
export async function handleResendInboundWebhook(request: Request): Promise<Response> {
  const webhookSecret = process.env["RESEND_WEBHOOK_SECRET"];
  if (!webhookSecret) {
    console.error("[resend-inbound] RESEND_WEBHOOK_SECRET is not set");
    return new Response(JSON.stringify({ error: "Webhook not configured" }), {
      status: 503,
      headers: { "content-type": "application/json" },
    });
  }

  const apiKey = process.env["RESEND_API_KEY"];
  if (!apiKey) {
    console.error("[resend-inbound] RESEND_API_KEY is not set");
    return new Response(JSON.stringify({ error: "Resend not configured" }), {
      status: 503,
      headers: { "content-type": "application/json" },
    });
  }

  // Raw body is required for signature verification.
  const payload = await request.text();

  const svixId = request.headers.get("svix-id");
  const svixTimestamp = request.headers.get("svix-timestamp");
  const svixSignature = request.headers.get("svix-signature");

  if (!svixId || !svixTimestamp || !svixSignature) {
    console.warn("[resend-inbound] Missing svix headers");
    return new Response(JSON.stringify({ error: "Missing signature headers" }), {
      status: 400,
      headers: { "content-type": "application/json" },
    });
  }

  // Verify the webhook signature using the Resend SDK (Svix-based).
  const resend = new Resend(apiKey);
  let event: WebhookEventPayload;
  try {
    event = resend.webhooks.verify({
      payload,
      headers: { id: svixId, timestamp: svixTimestamp, signature: svixSignature },
      webhookSecret,
    });
  } catch {
    console.warn("[resend-inbound] Invalid webhook signature");
    return new Response(JSON.stringify({ error: "Invalid signature" }), {
      status: 401,
      headers: { "content-type": "application/json" },
    });
  }

  // Build dependencies and process.
  const deps: InboundDeps = {
    resend: resend as unknown as InboundResendClient,
    sb: svcClient(),
    forwardTo: process.env["INBOUND_FORWARD_TO"],
    fromEmail: process.env["RESEND_FROM_EMAIL"] ?? "SchoolPay Lite <noreply@schoolpaylite.com.ng>",
  };

  try {
    const result = await processInboundEvent(event, deps);
    return new Response(JSON.stringify(result.body), {
      status: result.status,
      headers: { "content-type": "application/json" },
    });
  } catch (err) {
    console.error("[resend-inbound] Unhandled error:", err);
    return new Response(JSON.stringify({ error: "Internal error" }), {
      status: 500,
      headers: { "content-type": "application/json" },
    });
  }
}
