/**
 * Paystack integration — server functions (run on the server, never shipped
 * to the browser). Uses PAYSTACK_SECRET_KEY + SUPABASE_SERVICE_ROLE_KEY from
 * the platform-managed env file. The browser only calls these functions; it
 * never sees the secret keys.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { tierInfo, type PricingTier } from "./pricing";

const PAYSTACK_BASE = "https://api.paystack.co";

function svcClient() {
  const url = process.env.SUPABASE_URL ?? "";
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  // Tolerate a dashboard-style URL the same way the browser client does.
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

function nairaToKobo(naira: number): number {
  return Math.round(naira * 100);
}

export type InitPaymentInput = {
  email: string;
  schoolId: string;
  plan: PricingTier;
  /** Founding-program pricing (first 3 months) when true. */
  founding: boolean;
};

export type InitPaymentResult =
  | { ok: true; authorizationUrl: string; reference: string }
  | { ok: false; error: string };

export const initializeSubscriptionPayment = createServerFn(
  "POST",
  async (input: InitPaymentInput): Promise<InitPaymentResult> => {
    const secret = process.env.PAYSTACK_SECRET_KEY;
    if (!secret) return { ok: false, error: "Paystack is not configured." };

    const info = tierInfo(input.plan);
    if (!info) return { ok: false, error: "Unknown plan." };
    const amountNaira = input.founding ? info.foundingPrice : info.price;
    if (amountNaira <= 0) return { ok: false, error: "Free plans do not require payment." };

    const reference = `SPL-${input.plan.toUpperCase()}-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 6)}`;
    const amountKobo = nairaToKobo(amountNaira);

    // 1. Initialize the transaction on Paystack.
    const res = await fetch(`${PAYSTACK_BASE}/transaction/initialize`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: input.email,
        amount: amountKobo,
        reference,
        callback_url: `${process.env.BASE44_PUBLIC_HOST_SUFFIX ? `https://3000-${process.env.BASE44_PUBLIC_HOST_SUFFIX}` : ""}/principal/subscription-payment?reference=${reference}`,
        metadata: {
          school_id: input.schoolId,
          plan: input.plan,
          amount_kobo: amountKobo,
          custom_fields: [
            { display_name: "School ID", variable_name: "school_id", value: input.schoolId },
            { display_name: "Plan", variable_name: "plan", value: input.plan },
          ],
        },
      }),
    });
    const json: any = await res.json();
    if (!json?.status || !json?.data?.authorization_url) {
      return { ok: false, error: json?.message ?? "Paystack initialization failed." };
    }

    // 2. Record a pending subscription row so we can reconcile on callback.
    const sb = svcClient();
    await sb.from("subscriptions").upsert(
      {
        school_id: input.schoolId,
        plan: input.plan,
        status: "trial",
        amount_kobo: amountKobo,
        renews_on: null,
      },
      { onConflict: "school_id" },
    );

    return { ok: true, authorizationUrl: json.data.authorization_url, reference };
  },
);

export type VerifyResult =
  | { ok: true; status: string; reference: string }
  | { ok: false; error: string };

export const verifyPaystackPayment = createServerFn(
  "POST",
  async (reference: string): Promise<VerifyResult> => {
    const secret = process.env.PAYSTACK_SECRET_KEY;
    if (!secret) return { ok: false, error: "Paystack is not configured." };
    if (!reference) return { ok: false, error: "Missing payment reference." };

    const res = await fetch(`${PAYSTACK_BASE}/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${secret}` },
    });
    const json: any = await res.json();
    if (!json?.status) return { ok: false, error: json?.message ?? "Verification failed." };

    const data = json.data ?? {};
    const paid = data.status === "success";
    const meta = data.metadata ?? {};
    const schoolId = meta.school_id ?? data.metadata?.school_id;
    const plan = meta.plan ?? data.metadata?.plan;

    if (paid && schoolId && plan) {
      const sb = svcClient();
      const renewsOn = new Date();
      renewsOn.setMonth(renewsOn.getMonth() + 1);
      await sb.from("subscriptions").upsert(
        {
          school_id: schoolId,
          plan,
          status: "active",
          amount_kobo: data.amount ?? 0,
          renews_on: renewsOn.toISOString().slice(0, 10),
        },
        { onConflict: "school_id" },
      );
      // Mirror into the school record so plan/status is consistent everywhere.
      await sb.from("schools").update({ plan, status: "approved" }).eq("id", schoolId);
    }

    return { ok: true, status: data.status ?? "unknown", reference };
  },
);

/**
 * Webhook handler — called by Paystack on payment events. Mounted as a raw
 * route in src/routes/api.paystack-webhook.ts so the body is JSON, not a
 * server function payload.
 */
export async function handlePaystackWebhook(req: Request): Promise<Response> {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return new Response("not configured", { status: 503 });

  const signature = req.headers.get("x-paystack-signature") ?? "";
  const body = await req.text();

  // Verify the signature with HMAC SHA512 of the raw body.
  const { createHmac } = await import("node:crypto");
  const hash = createHmac("sha512", secret).update(body).digest("hex");
  if (hash !== signature) return new Response("invalid signature", { status: 401 });

  let event: any;
  try {
    event = JSON.parse(body);
  } catch {
    return new Response("bad json", { status: 400 });
  }

  if (event?.event === "charge.success") {
    const data = event.data ?? {};
    const meta = data.metadata ?? {};
    const schoolId = meta.school_id;
    const plan = meta.plan;
    if (schoolId && plan) {
      const sb = svcClient();
      const renewsOn = new Date();
      renewsOn.setMonth(renewsOn.getMonth() + 1);
      await sb.from("subscriptions").upsert(
        {
          school_id: schoolId,
          plan,
          status: "active",
          amount_kobo: data.amount ?? 0,
          renews_on: renewsOn.toISOString().slice(0, 10),
        },
        { onConflict: "school_id" },
      );
      await sb.from("schools").update({ plan, status: "approved" }).eq("id", schoolId);
    }
  }

  return new Response(JSON.stringify({ received: true }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}
