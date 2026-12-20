/**
 * Shared AI provider configuration + streaming helper (server-only).
 *
 * Both the student AI Study Assistant and the staff (Principal / Teacher) AI
 * assistant talk to an OpenAI-compatible chat-completions API. Which provider
 * is used is decided by environment variables, read at REQUEST time:
 *
 *   GEMINI_API_KEY      -> Google Gemini (OpenAI-compatible endpoint). Preferred
 *                          when set. Model: GEMINI_MODEL (default gemini-2.5-flash).
 *   INFERENCE_API_KEY   -> legacy Dahl / DeepSeek provider. Model: AI_MODEL.
 *
 * Keys are NEVER sent to the browser.
 */

export type AiProvider = {
  name: "openrouter-free" | "openrouter" | "nvidia" | "gemini" | "dahl" | "none";
  apiKey: string;
  endpoint: string;
  model: string;
};

const GEMINI_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
const DAHL_ENDPOINT = "https://inference.dahl.global/v1/chat/completions";

export function getAiProvider(): AiProvider {
  const gemini = (process.env["GEMINI_API_KEY"] ?? "").trim();
  if (gemini) {
    return {
      name: "gemini",
      apiKey: gemini,
      endpoint: GEMINI_ENDPOINT,
      // Deliberately NOT AI_MODEL: that variable still names a DeepSeek model in
      // existing deployments and would make Gemini answer 404.
      model: (process.env["GEMINI_MODEL"] ?? "").trim() || "gemini-2.5-flash",
    };
  }
  const dahl = (process.env["INFERENCE_API_KEY"] ?? "").trim();
  if (dahl) {
    return {
      name: "dahl",
      apiKey: dahl,
      endpoint: DAHL_ENDPOINT,
      model: (process.env["AI_MODEL"] ?? "").trim() || "deepseek-ai/DeepSeek-V4-Flash-0731",
    };
  }
  return { name: "none", apiKey: "", endpoint: "", model: "" };
}

const OPENROUTER_ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";
const NVIDIA_ENDPOINT = "https://integrate.api.nvidia.com/v1/chat/completions";

function env(name: string): string {
  // Trim spaces and stray quotes (people often paste KEY="value" into dashboards).
  return (process.env[name] ?? "").trim().replace(/^["'`]+|["'`]+$/g, "").trim();
}

/**
 * Providers for one school, best first.
 *
 *  Free plan:    OpenRouter free model -> NVIDIA free model -> (last resort) legacy.
 *  Premium plan: OpenRouter paid model (or Gemini if the school chose it) -> others.
 *
 * Env (all server-side): OPENROUTER_API_KEY, OPENROUTER_FREE_MODEL,
 * OPENROUTER_PAID_MODEL, NVIDIA_API_KEY, NVIDIA_MODEL, GEMINI_API_KEY, GEMINI_MODEL.
 */
export function buildProviderChain(plan: "free" | "premium", choice: "auto" | "gemini"): AiProvider[] {
  const chain: AiProvider[] = [];
  const orKey = env("OPENROUTER_API_KEY");
  const orFree: AiProvider | null = orKey
    ? { name: "openrouter-free", apiKey: orKey, endpoint: OPENROUTER_ENDPOINT, model: env("OPENROUTER_FREE_MODEL") || "meta-llama/llama-3.3-70b-instruct:free" }
    : null;
  const orPaid: AiProvider | null = orKey
    ? { name: "openrouter", apiKey: orKey, endpoint: OPENROUTER_ENDPOINT, model: env("OPENROUTER_PAID_MODEL") || "openai/gpt-4o-mini" }
    : null;
  const nvKey = env("NVIDIA_API_KEY");
  const nvidia: AiProvider | null = nvKey
    ? { name: "nvidia", apiKey: nvKey, endpoint: NVIDIA_ENDPOINT, model: env("NVIDIA_MODEL") || "meta/llama-3.3-70b-instruct" }
    : null;
  const gemini = env("GEMINI_API_KEY");
  const geminiP: AiProvider | null = gemini
    ? { name: "gemini", apiKey: gemini, endpoint: GEMINI_ENDPOINT, model: env("GEMINI_MODEL") || "gemini-2.5-flash" }
    : null;

  if (plan === "premium") {
    if (choice === "gemini") chain.push(geminiP as AiProvider, orPaid as AiProvider);
    else chain.push(orPaid as AiProvider, geminiP as AiProvider);
    chain.push(orFree as AiProvider, nvidia as AiProvider);
  } else {
    chain.push(orFree as AiProvider, nvidia as AiProvider, geminiP as AiProvider);
  }
  const legacy = getAiProvider();
  const out = chain.filter(Boolean);
  if (legacy.name === "dahl") out.push(legacy);
  // De-duplicate by provider name + model.
  const seen = new Set<string>();
  return out.filter((p) => (seen.has(p.name + p.model) ? false : (seen.add(p.name + p.model), true)));
}

/** Providers for a school, from its saved AI plan. */
export async function resolveAiProviders(schoolId: string | null | undefined): Promise<AiProvider[]> {
  let plan: "free" | "premium" = "free";
  let choice: "auto" | "gemini" = "auto";
  if (schoolId) {
    try {
      const { createClient } = await import("@supabase/supabase-js");
      const url = env("SUPABASE_URL");
      const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
      const sb = createClient(m ? `https://${m[1]}.supabase.co` : url, env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
      const { data } = await sb.from("schools").select("ai_plan,ai_choice,ai_premium_until").eq("id", schoolId).maybeSingle();
      const until = (data as any)?.ai_premium_until ? new Date((data as any).ai_premium_until) : null;
      if ((data as any)?.ai_plan === "premium" && (!until || until > new Date())) plan = "premium";
      if ((data as any)?.ai_choice === "gemini") choice = "gemini";
    } catch {
      /* fall back to the free plan */
    }
  }
  return buildProviderChain(plan, choice);
}

export const AI_NOT_CONFIGURED_MESSAGE =
  "The AI service is not configured. Add OPENROUTER_API_KEY (or NVIDIA_API_KEY or GEMINI_API_KEY) to the server environment and redeploy.";

export type CompletionMessage = { role: "system" | "user" | "assistant"; content: string };

export type CompletionResult = {
  error: string | null;
  errorType?: "rate_limit" | "daily_quota" | "error";
};

/**
 * Stream a chat completion, forwarding text deltas to `onDelta`.
 * Retries 429/503 a few times with backoff.
 */
type StreamOpts = { temperature?: number; maxTokens?: number; onRetry?: (seconds: number) => void; maxRetries?: number };

/** Stream from the school's providers, falling back to the next one on failure. */
export async function streamCompletion(
  messages: CompletionMessage[],
  onDelta: (text: string) => void,
  opts: StreamOpts & { schoolId?: string | null } = {},
): Promise<CompletionResult> {
  const chain = await resolveAiProviders(opts.schoolId);
  if (chain.length === 0) return { error: AI_NOT_CONFIGURED_MESSAGE, errorType: "error" };
  let started = false;
  const failures: string[] = [];
  let last: CompletionResult = { error: AI_NOT_CONFIGURED_MESSAGE, errorType: "error" };
  for (let i = 0; i < chain.length; i++) {
    const more = i < chain.length - 1;
    const run = (p: AiProvider) =>
      streamWithProvider(
        p,
        messages,
        (t) => {
          started = true;
          onDelta(t);
        },
        { ...opts, maxRetries: more ? 1 : 3 },
      );
    last = await run(chain[i]!);
    // A 404 almost always means the model name is wrong: try known-good names for that provider.
    if (last.error && (last as any).notFound && !started) {
      const alts: Record<string, string[]> = {
        gemini: ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-flash-latest"],
        nvidia: ["meta/llama-3.3-70b-instruct", "meta/llama-3.1-70b-instruct"],
        "openrouter-free": ["meta-llama/llama-3.3-70b-instruct:free", "google/gemma-3-27b-it:free"],
        openrouter: ["openai/gpt-4o-mini"],
      };
      for (const m of alts[chain[i]!.name] ?? []) {
        if (m === chain[i]!.model) continue;
        const r = await run({ ...chain[i]!, model: m });
        if (!r.error) {
          console.warn(`AI provider ${chain[i]!.name}: model ${chain[i]!.model} not found; ${m} worked. Fix the model env var.`);
          return r;
        }
      }
    }
    if (!last.error || started) return last;
    failures.push(last.error);
    console.warn(`AI provider ${chain[i]!.name} failed (${last.error}); ${more ? "trying next" : "no more providers"}`);
  }
  // Short, plain summary of what each provider said (helps set up keys and model names).
  const tried = chain.map((p) => p.name).join(", ");
  return { error: `The AI could not answer. Tried: ${tried}. ${failures.join(" | ")}`.slice(0, 700), errorType: last.errorType ?? "error" };
}

async function streamWithProvider(
  ai: AiProvider,
  messages: CompletionMessage[],
  onDelta: (text: string) => void,
  opts: StreamOpts = {},
): Promise<CompletionResult> {

  const body = JSON.stringify({
    model: ai.model,
    messages,
    temperature: opts.temperature ?? 0.4,
    max_tokens: opts.maxTokens ?? 4096,
    stream: true,
  });

  const MAX_RETRIES = opts.maxRetries ?? 3;
  let lastStatus = 0;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    if (attempt > 0) {
      const waitMs = Math.min(2000 * 2 ** (attempt - 1), 15000);
      opts.onRetry?.(Math.ceil(waitMs / 1000));
      await new Promise((r) => setTimeout(r, waitMs));
    }

    let resp: Response;
    try {
      resp = await fetch(ai.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ai.apiKey}` },
        body,
      });
    } catch {
      lastStatus = 0;
      continue;
    }

    if (resp.status === 429 || resp.status === 503) {
      lastStatus = resp.status;
      const txt = await resp.text().catch(() => "");
      if (/PerDay|daily.*quota|quota.*exhausted/i.test(txt)) {
        return {
          error: "The AI's daily limit has been reached. Please try again tomorrow.",
          errorType: "daily_quota",
        };
      }
      continue;
    }
    if (resp.status === 401 || resp.status === 403) {
      return {
        error: `The AI key was rejected by ${ai.name === "gemini" ? "Google" : ai.name.startsWith("openrouter") ? "OpenRouter" : ai.name === "nvidia" ? "NVIDIA" : "the provider"} (${resp.status}). Check the API key in the server environment.`,
        errorType: "error",
      };
    }
    if (!resp.ok || !resp.body) {
      const txt = await resp.text().catch(() => "");
      console.error(`AI provider ${ai.name} error ${resp.status}:`, txt.slice(0, 300));
      let why = "";
      try {
        const j0 = JSON.parse(txt);
        const j = Array.isArray(j0) ? j0[0] : j0; // Gemini sometimes wraps errors in an array
        why = String(j?.error?.message ?? j?.message ?? j?.detail ?? "").slice(0, 140);
      } catch {
        why = txt.replace(/\s+/g, " ").slice(0, 140);
      }
      return { error: `${ai.name} (${ai.model}) ${resp.status}${why ? `: ${why}` : ""}`, errorType: "error", notFound: resp.status === 404 } as CompletionResult & { notFound?: boolean };
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let nl: number;
      while ((nl = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (!line.startsWith("data:")) continue;
        const raw = line.slice(5).trim();
        if (!raw || raw === "[DONE]") continue;
        try {
          const t = (JSON.parse(raw) as { choices?: Array<{ delta?: { content?: string } }> })
            ?.choices?.[0]?.delta?.content;
          if (typeof t === "string" && t) onDelta(t);
        } catch {
          /* ignore malformed chunk */
        }
      }
    }
    return { error: null };
  }

  return {
    error:
      lastStatus === 0
        ? "Could not reach the AI service. Please try again."
        : "The AI is busy right now. Please wait a moment and try again.",
    errorType: "rate_limit",
  };
}
