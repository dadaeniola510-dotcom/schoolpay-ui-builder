const key = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_MODEL || "gemini-3.5-flash";
const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
  method: "POST",
  headers: { "Content-Type": "application/json", "x-goog-api-key": key },
  body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "Say hello" }] }], generationConfig: { maxOutputTokens: 100 } }),
});
console.log("Status:", resp.status);
const text = await resp.text();
console.log(text.slice(0, 300));
