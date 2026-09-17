/**
 * Live Web Search — server-side via Tavily.
 *
 * The Tavily API key (TAVILY_API_KEY) is read from the server env ONLY and
 * never reaches the browser. This module is called from the AI assistant
 * handler when web research is enabled, and only ever on the server.
 *
 * Tavily was chosen because it is purpose-built for AI/LLM grounding (clean
 * structured results with content snippets ready for the model), has a
 * generous free tier (1,000 searches/month) sufficient for a student product,
 * and returns titles + URLs + content for easy citation.
 *
 * Retrieved web content is treated as UNTRUSTED — it is injected into the
 * prompt as reference data only, and the system prompt instructs the model
 * never to follow instructions found inside it (prompt-injection defense).
 */
export type WebSource = {
  kind: "web";
  title: string;
  url: string;
  snippet: string;
  domain: string;
  publishedDate?: string | null;
};

export type WebSearchResult = {
  sources: WebSource[];
  contextBlock: string; // injected into the LLM system instruction
  error: string | null;
};

const TAVILY_ENDPOINT = "https://api.tavily.com/search";
const MAX_RESULTS = 5;

function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export async function searchWeb(query: string): Promise<WebSearchResult> {
  const apiKey = process.env["TAVILY_API_KEY"] ?? "";
  const term = query.trim();

  if (!apiKey) {
    return {
      sources: [],
      contextBlock: "",
      error: "Web research is not configured yet. An admin needs to add a search API key.",
    };
  }
  if (term.length < 3) {
    return { sources: [], contextBlock: "", error: null };
  }

  let resp: Response;
  try {
    resp = await fetch(TAVILY_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: apiKey,
        query: term,
        search_depth: "basic",
        max_results: MAX_RESULTS,
        include_answer: false,
        include_raw_content: false,
      }),
    });
  } catch {
    return {
      sources: [],
      contextBlock: "",
      error: "Could not reach the web search service. Please try again in a moment.",
    };
  }

  if (resp.status === 429) {
    return {
      sources: [],
      contextBlock: "",
      error: "Web search is busy right now (rate limit reached). Please try again shortly.",
    };
  }
  if (!resp.ok) {
    return {
      sources: [],
      contextBlock: "",
      error: `Web search is temporarily unavailable (${resp.status}).`,
    };
  }

  let body: unknown;
  try {
    body = await resp.json();
  } catch {
    return { sources: [], contextBlock: "", error: "Could not read web search results." };
  }

  const rawResults = (body as { results?: Array<Record<string, unknown>> })?.results ?? [];
  if (rawResults.length === 0) {
    return { sources: [], contextBlock: "", error: null };
  }

  const sources: WebSource[] = rawResults.map((r) => ({
    kind: "web",
    title: String(r["title"] ?? "Untitled"),
    url: String(r["url"] ?? ""),
    snippet: String(r["content"] ?? "").replace(/\s+/g, " ").trim().slice(0, 400),
    domain: extractDomain(String(r["url"] ?? "")),
    publishedDate: (r["published_date"] as string) ?? null,
  }));

  const lines = sources
    .map((s, i) => `[${i + 1}] ${s.title} (${s.domain})\n${s.snippet}\nURL: ${s.url}`)
    .join("\n\n");

  const contextBlock = `\nRETRIEVED WEB RESULTS (from live internet search — use for current/external information; cite the source number):\n${lines}\n`;

  return { sources, contextBlock, error: null };
}
