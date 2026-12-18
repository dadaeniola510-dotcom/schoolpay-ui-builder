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
  name: "gemini" | "dahl" | "none";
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

export const AI_NOT_CONFIGURED_MESSAGE =
  "The AI service is not configured. Add GEMINI_API_KEY to the server environment and redeploy.";

export type CompletionMessage = { role: "system" | "user" | "assistant"; content: string };

export type CompletionResult = {
  error: string | null;
  errorType?: "rate_limit" | "daily_quota" | "error";
};

/**
 * Stream a chat completion, forwarding text deltas to `onDelta`.
 * Retries 429/503 a few times with backoff.
 */
export async function streamCompletion(
  messages: CompletionMessage[],
  onDelta: (text: string) => void,
  opts: { temperature?: number; maxTokens?: number; onRetry?: (seconds: number) => void } = {},
): Promise<CompletionResult> {
  const ai = getAiProvider();
  if (ai.name === "none") return { error: AI_NOT_CONFIGURED_MESSAGE, errorType: "error" };

  const body = JSON.stringify({
    model: ai.model,
    messages,
    temperature: opts.temperature ?? 0.4,
    max_tokens: opts.maxTokens ?? 4096,
    stream: true,
  });

  const MAX_RETRIES = 3;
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
        error: `The AI key was rejected by ${ai.name === "gemini" ? "Google" : "the provider"} (${resp.status}). Check the API key in the server environment.`,
        errorType: "error",
      };
    }
    if (!resp.ok || !resp.body) {
      const txt = await resp.text().catch(() => "");
      console.error(`AI provider ${ai.name} error ${resp.status}:`, txt.slice(0, 300));
      return { error: `The AI service returned an error (${resp.status}).`, errorType: "error" };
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
