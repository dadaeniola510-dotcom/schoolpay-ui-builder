/** Small server-only email sender (Resend). The key never reaches the browser. */
export async function sendSimpleEmail(input: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const apiKey = process.env["RESEND_API_KEY"];
  if (!apiKey) return { ok: false, error: "Email service is not configured (RESEND_API_KEY missing)." };
  const from = process.env["RESEND_FROM_EMAIL"] ?? "SchoolPay Lite <noreply@schoolpaylite.com.ng>";
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: input.to, subject: input.subject, text: input.text, html: input.html }),
    });
    if (!res.ok) {
      console.error(`[simple-email] Resend HTTP ${res.status}`);
      return { ok: false, error: `The email could not be sent (${res.status}).` };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not reach the email service." };
  }
}

export function passwordEmail(opts: { name: string; schoolName: string; link: string; kind: "welcome" | "reset"; inviter?: string }) {
  const welcome = opts.kind === "welcome";
  const subject = welcome ? `Set up your ${opts.schoolName} login` : `Reset your ${opts.schoolName} password`;
  const lead = welcome
    ? `${opts.inviter ?? "Your teacher"} has added you to ${opts.schoolName} on SchoolPay Lite. Tap the button to choose your own password.`
    : `Your teacher approved your request. Tap the button to choose a new password.`;
  const text = `Hello ${opts.name},\n\n${lead}\n\n${opts.link}\n\nThis link works once and expires soon. If you did not ask for this, ignore this email.\n\n— SchoolPay Lite`;
  const html = `<!DOCTYPE html><html><body style="font-family:Inter,system-ui,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#1a1a2e;"><h2>${subject}</h2><p>Hello ${opts.name},</p><p>${lead}</p><p style="margin:24px 0;"><a href="${opts.link}" style="display:inline-block;background:#1a1a2e;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;">Choose my password</a></p><p style="font-size:13px;color:#777;">This link works once and expires soon. If you did not ask for this, ignore this email.</p></body></html>`;
  return { subject, text, html };
}
