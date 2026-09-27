/**
 * Server-side staff invitation email sender.
 *
 * Sends a custom invitation email directly via the Resend API (server-only).
 * The RESEND_API_KEY is NEVER exposed to the browser — this module is only
 * imported by *.server.ts files.
 *
 * This is separate from Supabase Auth's built-in email service (which handles
 * signup confirmation OTPs and password resets via the Supabase → Resend SMTP
 * relay). Staff invitation emails need a custom body with our custom invite
 * link, so they go directly to the Resend API.
 */
import { canonicalUrl } from "./url";

export type SendInvitationEmailInput = {
  recipientEmail: string;
  recipientName: string;
  role: "teacher" | "principal" | "finance_staff";
  schoolName: string;
  inviteCode: string;
  schoolId: string;
  campusName?: string | null;
};

export type SendInvitationEmailResult =
  | { ok: true; messageId: string }
  | { ok: false; error: string };

/** Resend API endpoint for sending a single email. */
const RESEND_ENDPOINT = "https://api.resend.com/emails";

function roleLabel(role: string): string {
  if (role === "principal") return "Principal";
  if (role === "teacher") return "Teacher";
  if (role === "finance_staff") return "Finance Staff";
  return role;
}

/**
 * Sends a staff invitation email via the Resend API.
 *
 * Returns { ok: true, messageId } only when the Resend API responds with
 * HTTP 200 and a message id. Any failure (missing key, network error,
 * non-200 response) returns { ok: false, error } — the caller MUST surface
 * this to the user so a failed email never silently appears successful.
 */
export async function sendStaffInvitationEmail(
  input: SendInvitationEmailInput,
): Promise<SendInvitationEmailResult> {
  const apiKey = process.env["RESEND_API_KEY"];
  if (!apiKey) {
    console.error(
      "[invitation-email] RESEND_API_KEY is not set — cannot send invitation email to",
      input.recipientEmail,
    );
    return {
      ok: false,
      error:
        "Email service is not configured (RESEND_API_KEY missing). The invitation was created but no email was sent. Please share the invite link manually or ask the admin to configure the email service.",
    };
  }

  // Sender address — configurable via env, defaults to the production domain.
  const fromEmail =
    process.env["RESEND_FROM_EMAIL"] ??
    "SchoolPay Lite <noreply@schoolpaylite.com.ng>";

  // Build the invite link using the canonical URL (trusted APP_URL, never
  // the request host).
  const inviteLink = canonicalUrl(
    `/accept-invite?invite=${encodeURIComponent(input.inviteCode)}&school=${encodeURIComponent(input.schoolId)}`,
  );

  const campusLine = input.campusName
    ? ` You will be leading the <strong>${input.campusName}</strong> campus.`
    : "";
  const campusText = input.campusName ? ` You will be leading the ${input.campusName} campus.` : "";

  const subject = `You're invited to join ${input.schoolName} as ${roleLabel(input.role)} on SchoolPay Lite`;

  const textBody = [
    `Hello ${input.recipientName},`,
    ``,
    `You have been invited to join ${input.schoolName} as a ${roleLabel(input.role)} on SchoolPay Lite.${campusText}`,
    ``,
    `Click the link below to accept your invitation and create your account:`,
    inviteLink,
    ``,
    `This invitation expires in 7 days. If you did not expect this invitation, you can safely ignore this email.`,
    ``,
    `— SchoolPay Lite`,
  ].join("\n");

  const htmlBody = [
    `<!DOCTYPE html>`,
    `<html><body style="font-family:Inter,system-ui,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#1a1a2e;">`,
    `<h2 style="color:#1a1a2e;">You're invited to join ${input.schoolName}</h2>`,
    `<p>Hello ${input.recipientName},</p>`,
    `<p>You have been invited to join <strong>${input.schoolName}</strong> as a <strong>${roleLabel(input.role)}</strong> on SchoolPay Lite.${campusLine}</p>`,
    `<p style="margin:24px 0;">`,
    `  <a href="${inviteLink}" style="display:inline-block;background:#1a1a2e;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;">Accept Invitation</a>`,
    `</p>`,
    `<p style="font-size:14px;color:#666;">Or copy this link: <br><span style="word-break:break-all;">${inviteLink}</span></p>`,
    `<hr style="border:none;border-top:1px solid #eee;margin:24px 0;">`,
    `<p style="font-size:13px;color:#999;">This invitation expires in 7 days. If you did not expect this invitation, you can safely ignore this email.</p>`,
    `<p style="font-size:13px;color:#999;">— SchoolPay Lite</p>`,
    `</body></html>`,
  ].join("\n");

  try {
    const res = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: input.recipientEmail,
        subject,
        text: textBody,
        html: htmlBody,
      }),
    });

    if (!res.ok) {
      const errorText = await res.text().catch(() => "");
      console.error(
        `[invitation-email] Resend API returned HTTP ${res.status} for ${input.recipientEmail}:`,
        errorText,
      );
      return {
        ok: false,
        error: `Email delivery failed (HTTP ${res.status}). ${errorText.slice(0, 200)}`,
      };
    }

    const data = await res.json().catch(() => ({}));
    const messageId = data?.id ?? data?.messageId ?? "unknown";

    console.log(
      `[invitation-email] Invitation email sent to ${input.recipientEmail} (Resend id: ${messageId})`,
    );

    return { ok: true, messageId };
  } catch (err: any) {
    console.error(
      `[invitation-email] Failed to send invitation email to ${input.recipientEmail}:`,
      err?.message ?? err,
    );
    return {
      ok: false,
      error: `Could not send invitation email: ${err?.message ?? "Network error"}`,
    };
  }
}
