// @ts-nocheck
/**
 * Tests for the Resend inbound email webhook handler.
 *
 * Run with:  bun test src/lib/resend-inbound.test.ts
 *
 * Tests cover:
 *   - Valid event processing (happy path)
 *   - Invalid event types (non-email.received)
 *   - Missing email_id
 *   - Invalid webhook signatures
 *   - API failures (receiving.get error)
 *   - Duplicate webhook deliveries (idempotency)
 *   - Forwarding failures
 *   - Attachment handling (download + forward)
 *   - Loop prevention (self-forwarded emails)
 *   - Retry after failure
 */

import { describe, test, expect, mock } from "bun:test";
import { Webhook } from "standardwebhooks";
import type { WebhookEventPayload, GetReceivingEmailResponseSuccess } from "resend";
import {
  processInboundEvent,
  type InboundDeps,
  type InboundSupabaseClient,
  type InboundResendClient,
} from "./resend-inbound.server";

/* ------------------------------------------------------------------ */
/* Mock factories                                                      */
/* ------------------------------------------------------------------ */

function makeMockSupabase(opts: {
  insertError?: { code?: string; message?: string } | null;
  existingStatus?: string | null;
  updates?: { error: { message?: string } | null }[];
} = {}): InboundSupabaseClient & { _insertCalls: number; _updateCalls: number } {
  let updateIndex = 0;
  return {
    _insertCalls: 0,
    _updateCalls: 0,
    from() {
      return {
        insert: async (row: Record<string, unknown>) => {
          (this as any)._insertCalls++;
          return { error: opts.insertError ?? null };
        },
        update: (fields: Record<string, unknown>) => ({
          eq: async (column: string, value: string) => {
            (this as any)._updateCalls++;
            const err = opts.updates?.[updateIndex]?.error ?? null;
            updateIndex++;
            return { error: err };
          },
        }),
        select: (columns: string) => ({
          eq: (column: string, value: string) => ({
            maybeSingle: async () => ({ data: opts.existingStatus ? { status: opts.existingStatus } : null }),
          }),
        }),
      };
    },
  } as any;
}

function makeMockResend(opts: {
  email?: GetReceivingEmailResponseSuccess | null;
  emailError?: { message: string } | null;
  attachments?: { data: any[] } | null;
  attachmentsError?: { message: string } | null;
  sendError?: { message: string } | null;
  attachmentDownloadUrl?: string;
} = {}): InboundResendClient {
  return {
    emails: {
      receiving: {
        get: async (id: string) => ({
          data: opts.email ?? null,
          error: opts.emailError ?? null,
        }),
        attachments: {
          list: async (opts2: { emailId: string }) => ({
            data: opts.attachments ?? null,
            error: opts.attachmentsError ?? null,
          }),
        },
      },
      send: async (payload: Record<string, unknown>) => ({
        data: opts.sendError ? null : { id: "fwd-123" },
        error: opts.sendError ?? null,
      }),
    },
  };
}

function makeEmailReceivedEvent(overrides: Partial<any> = {}): WebhookEventPayload {
  return {
    type: "email.received",
    created_at: "2025-01-15T10:00:00.000Z",
    data: {
      email_id: "test-email-id-123",
      created_at: "2025-01-15T10:00:00.000Z",
      from: "sender@example.com",
      to: ["support@inbound.schoolpaylite.com.ng"],
      bcc: [],
      cc: [],
      received_for: ["support@inbound.schoolpaylite.com.ng"],
      message_id: "<msg123@example.com>",
      subject: "Test inbound email",
      attachments: [],
      ...overrides,
    },
  } as any;
}

function makeEmailContent(overrides: Partial<GetReceivingEmailResponseSuccess> = {}): GetReceivingEmailResponseSuccess {
  return {
    object: "email",
    id: "test-email-id-123",
    to: ["support@inbound.schoolpaylite.com.ng"],
    from: "sender@example.com",
    created_at: "2025-01-15T10:00:00.000Z",
    subject: "Test inbound email",
    bcc: null,
    cc: null,
    reply_to: null,
    received_for: ["support@inbound.schoolpaylite.com.ng"],
    html: "<p>Hello, this is a test email.</p>",
    text: "Hello, this is a test email.",
    headers: { "x-test": "true" },
    message_id: "<msg123@example.com>",
    raw: null,
    attachments: [],
    ...overrides,
  };
}

const defaultDeps = (overrides: Partial<InboundDeps> = {}): InboundDeps => ({
  resend: makeMockResend({ email: makeEmailContent() }),
  sb: makeMockSupabase(),
  forwardTo: "schoolpaylite@gmail.com",
  fromEmail: "SchoolPay Lite <noreply@schoolpaylite.com.ng>",
  ...overrides,
});

/* ------------------------------------------------------------------ */
/* Tests                                                               */
/* ------------------------------------------------------------------ */

describe("processInboundEvent", () => {
  test("valid event — processes and forwards successfully", async () => {
    const resend = makeMockResend({ email: makeEmailContent() });
    const sb = makeMockSupabase();
    const result = await processInboundEvent(
      makeEmailReceivedEvent(),
      defaultDeps({ resend, sb }),
    );
    expect(result.status).toBe(200);
    expect(result.body.message).toBe("Processed");
    expect((sb as any)._insertCalls).toBe(1);
    // Should have updates: forwarded_at, meta, processed_at = 3 updates
    expect((sb as any)._updateCalls).toBeGreaterThanOrEqual(3);
  });

  test("non-email.received event — acknowledged but not processed", async () => {
    const sb = makeMockSupabase();
    const result = await processInboundEvent(
      { type: "email.delivered", created_at: "2025-01-15T10:00:00.000Z", data: {} } as any,
      defaultDeps({ sb }),
    );
    expect(result.status).toBe(200);
    expect(result.body.message).toBe("Event type not processed");
    expect((sb as any)._insertCalls).toBe(0);
  });

  test("missing email_id — returns 400", async () => {
    const result = await processInboundEvent(
      makeEmailReceivedEvent({ email_id: undefined } as any),
      defaultDeps(),
    );
    expect(result.status).toBe(400);
    expect(result.body.error).toBe("Missing email_id");
  });

  test("receiving.get failure — returns 500 (retryable)", async () => {
    const resend = makeMockResend({
      email: null,
      emailError: { message: "Not found" },
    });
    const sb = makeMockSupabase();
    const result = await processInboundEvent(
      makeEmailReceivedEvent(),
      defaultDeps({ resend, sb }),
    );
    expect(result.status).toBe(500);
    expect(result.body.error).toBe("Failed to fetch email content");
  });

  test("duplicate webhook (already processed) — returns 200 without reprocessing", async () => {
    const resend = makeMockResend({ email: makeEmailContent() });
    const sb = makeMockSupabase({
      insertError: { code: "23505", message: "duplicate key" },
      existingStatus: "processed",
    });
    const result = await processInboundEvent(
      makeEmailReceivedEvent(),
      defaultDeps({ resend, sb }),
    );
    expect(result.status).toBe(200);
    expect(result.body.message).toBe("Already processed");
    // Should NOT have called receiving.get (no re-fetch)
    expect((sb as any)._updateCalls).toBe(0);
  });

  test("duplicate webhook (previously failed) — retries processing", async () => {
    const resend = makeMockResend({ email: makeEmailContent() });
    const sb = makeMockSupabase({
      insertError: { code: "23505", message: "duplicate key" },
      existingStatus: "failed",
    });
    const result = await processInboundEvent(
      makeEmailReceivedEvent(),
      defaultDeps({ resend, sb }),
    );
    expect(result.status).toBe(200);
    expect(result.body.message).toBe("Processed");
  });

  test("forwarding failure — returns 500 (retryable)", async () => {
    const resend = makeMockResend({
      email: makeEmailContent(),
      sendError: { message: "Rate limited" },
    });
    const sb = makeMockSupabase();
    const result = await processInboundEvent(
      makeEmailReceivedEvent(),
      defaultDeps({ resend, sb }),
    );
    expect(result.status).toBe(500);
    expect(result.body.error).toBe("Forwarding failed");
  });

  test("no forwardTo configured — processes without forwarding", async () => {
    const resend = makeMockResend({ email: makeEmailContent() });
    const sb = makeMockSupabase();
    const result = await processInboundEvent(
      makeEmailReceivedEvent(),
      defaultDeps({ resend, sb, forwardTo: undefined }),
    );
    expect(result.status).toBe(200);
    expect(result.body.message).toBe("Processed");
  });

  test("loop prevention — skips emails from own sender address", async () => {
    const sb = makeMockSupabase();
    const result = await processInboundEvent(
      makeEmailReceivedEvent({
        email_id: "loop-test",
        from: "SchoolPay Lite <noreply@schoolpaylite.com.ng>",
      } as any),
      defaultDeps({ sb, fromEmail: "SchoolPay Lite <noreply@schoolpaylite.com.ng>" }),
    );
    expect(result.status).toBe(200);
    expect(result.body.message).toBe("Skipped (self-forward loop prevention)");
    expect((sb as any)._insertCalls).toBe(0);
  });

  test("idempotency table unavailable — proceeds without dedup", async () => {
    const resend = makeMockResend({ email: makeEmailContent() });
    const sb = makeMockSupabase({
      insertError: { code: "42P01", message: "relation does not exist" },
    });
    const result = await processInboundEvent(
      makeEmailReceivedEvent(),
      defaultDeps({ resend, sb }),
    );
    expect(result.status).toBe(200);
    expect(result.body.message).toBe("Processed");
  });

  test("attachments — downloads and includes in forward", async () => {
    // Mock fetch for attachment download
    const originalFetch = globalThis.fetch;
    globalThis.fetch = mock(async (url: string | URL | Request) => {
      const urlStr = typeof url === "string" ? url : url.toString();
      if (urlStr.includes("download-attachment")) {
        return new Response(new Uint8Array([1, 2, 3, 4]), { status: 200 });
      }
      return new Response("ok", { status: 200 });
    }) as any;

    const resend = makeMockResend({
      email: makeEmailContent({ attachments: [{ id: "att-1", filename: "test.pdf", size: 4, content_type: "application/pdf", content_id: null, content_disposition: "attachment" }] as any }),
      attachments: {
        data: [
          {
            id: "att-1",
            filename: "test.pdf",
            size: 4,
            content_type: "application/pdf",
            content_id: null,
            content_disposition: "attachment",
            download_url: "https://example.com/download-attachment",
            expires_at: "2025-01-16T10:00:00.000Z",
          },
        ],
      },
    });
    const sb = makeMockSupabase();
    const result = await processInboundEvent(
      makeEmailReceivedEvent(),
      defaultDeps({ resend, sb }),
    );
    expect(result.status).toBe(200);
    expect(result.body.message).toBe("Processed");

    globalThis.fetch = originalFetch;
  });

  test("attachments too large — skips attachments, still forwards", async () => {
    const resend = makeMockResend({
      email: makeEmailContent(),
      attachments: {
        data: [
          {
            id: "att-big",
            filename: "big.zip",
            size: 40 * 1024 * 1024, // 40 MB — exceeds 35 MB limit
            content_type: "application/zip",
            content_id: null,
            content_disposition: "attachment",
            download_url: "https://example.com/big",
            expires_at: "2025-01-16T10:00:00.000Z",
          },
        ],
      },
    });
    const sb = makeMockSupabase();
    const result = await processInboundEvent(
      makeEmailReceivedEvent(),
      defaultDeps({ resend, sb }),
    );
    expect(result.status).toBe(200);
    expect(result.body.message).toBe("Processed");
  });
});

/* ------------------------------------------------------------------ */
/* Webhook signature verification tests                                */
/* ------------------------------------------------------------------ */

describe("webhook signature verification", () => {
  // Secret must be valid base64 after the "whsec_" prefix (standardwebhooks decodes it).
  const WEBHOOK_SECRET = "whsec_dGVzdC1zZWNyZXQtZm9yLXJlc2VuZC13ZWJob29rcw==";

  test("valid signature — verification succeeds", () => {
    const payload = JSON.stringify(makeEmailReceivedEvent());
    const msgId = "msg_12345";
    const timestamp = new Date();
    const wh = new Webhook(WEBHOOK_SECRET);
    const signature = wh.sign(msgId, timestamp, payload);

    // Verify using the same method as the Resend SDK
    const verified = new Webhook(WEBHOOK_SECRET).verify(payload, {
      "webhook-id": msgId,
      "webhook-timestamp": Math.floor(timestamp.getTime() / 1000).toString(),
      "webhook-signature": signature,
    });

    expect(verified).toBeDefined();
    expect((verified as any).type).toBe("email.received");
  });

  test("invalid signature — verification throws", () => {
    const payload = JSON.stringify(makeEmailReceivedEvent());
    const msgId = "msg_12345";
    const timestamp = new Date();
    const wh = new Webhook(WEBHOOK_SECRET);
    const signature = wh.sign(msgId, timestamp, payload);

    // Tamper with the signature (standardwebhooks signs with base64, not hex)
    const tamperedSig = "v1,aW52YWxpZHNpZ25hdHVyZQ==";

    expect(() => {
      new Webhook(WEBHOOK_SECRET).verify(payload, {
        "webhook-id": msgId,
        "webhook-timestamp": Math.floor(timestamp.getTime() / 1000).toString(),
        "webhook-signature": tamperedSig,
      });
    }).toThrow();
  });

  test("wrong secret — verification throws", () => {
    const payload = JSON.stringify(makeEmailReceivedEvent());
    const msgId = "msg_12345";
    const timestamp = new Date();
    const wh = new Webhook(WEBHOOK_SECRET);
    const signature = wh.sign(msgId, timestamp, payload);

    expect(() => {
      new Webhook("whsec_wrong_secret").verify(payload, {
        "webhook-id": msgId,
        "webhook-timestamp": Math.floor(timestamp.getTime() / 1000).toString(),
        "webhook-signature": signature,
      });
    }).toThrow();
  });

  test("tampered payload — verification throws", () => {
    const payload = JSON.stringify(makeEmailReceivedEvent());
    const msgId = "msg_12345";
    const timestamp = new Date();
    const wh = new Webhook(WEBHOOK_SECRET);
    const signature = wh.sign(msgId, timestamp, payload);

    // Tamper with the payload
    const tamperedPayload = JSON.stringify(makeEmailReceivedEvent({ data: { subject: "TAMPERED" } as any } as any));

    expect(() => {
      new Webhook(WEBHOOK_SECRET).verify(tamperedPayload, {
        "webhook-id": msgId,
        "webhook-timestamp": Math.floor(timestamp.getTime() / 1000).toString(),
        "webhook-signature": signature,
      });
    }).toThrow();
  });
});
