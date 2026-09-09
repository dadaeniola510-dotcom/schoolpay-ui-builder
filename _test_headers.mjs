const key = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_MODEL || "gemini-3.5-flash";
const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
const resp = await fetch(endpoint, {
  method: "POST",
  headers: { "Content-Type": "application/json", "x-goog-api-key": key },
  body: JSON.stringify({
    contents: [{ role: "user", parts: [{ text: "Say hi" }] }],
    generationConfig: { maxOutputTokens: 50 },
  }),
});
console.log("Status:", resp.status);
// Print all response headers
for (const [k, v] of resp.headers.entries()) {
  console.log(`  ${k}: ${v}`);
}
if (!resp.ok) {
  const text = await resp.text();
  console.log("Body:", text.slice(0, 500));
}
