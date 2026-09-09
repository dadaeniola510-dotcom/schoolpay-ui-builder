// Quick ping to verify the Gemini API key works and identify the model
const key = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_MODEL || "gemini-3.5-flash";
console.log("Model:", model);
console.log("Key present:", !!key, "Key length:", key?.length);

const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
const resp = await fetch(endpoint, {
  method: "POST",
  headers: { "Content-Type": "application/json", "x-goog-api-key": key },
  body: JSON.stringify({
    contents: [{ role: "user", parts: [{ text: "Say hello in 3 words." }] }],
    generationConfig: { maxOutputTokens: 20 },
  }),
});
console.log("Status:", resp.status);
const text = await resp.text();
console.log("Response:", text.slice(0, 500));
