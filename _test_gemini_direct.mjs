// Test the Gemini streaming endpoint directly with a proper timeout
const key = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_MODEL || "gemini-3.5-flash";
const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`;

console.log("Model:", model);
console.log("Endpoint:", endpoint);

const start = Date.now();
const controller = new AbortController();
const timeout = setTimeout(() => controller.abort(), 60000); // 60s timeout

try {
  const resp = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: "Say hello in 5 words." }] }],
      generationConfig: { maxOutputTokens: 100 },
    }),
    signal: controller.signal,
  });

  console.log("Status:", resp.status, "Time:", Date.now() - start, "ms");

  if (resp.ok && resp.body) {
    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let text = "";
    let buffer = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let nl;
      while ((nl = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (!line.startsWith("data:")) continue;
        try {
          const p = JSON.parse(line.slice(5).trim());
          const parts = p.candidates?.[0]?.content?.parts ?? [];
          for (const part of parts) {
            if (part.text && !part.thought) text += part.text;
          }
        } catch {}
      }
    }
    console.log("Response text:", text);
    console.log("Total time:", Date.now() - start, "ms");
  } else {
    const txt = await resp.text();
    console.log("Error body:", txt.slice(0, 500));
  }
} catch (e) {
  console.log("Error:", e.name, e.message);
  console.log("Time:", Date.now() - start, "ms");
} finally {
  clearTimeout(timeout);
}
