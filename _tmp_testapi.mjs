import { createClient } from "@supabase/supabase-js";

const url = "https://qnixnrlqzpwyffkdxifs.supabase.co";
const anonKey = process.env.SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

// Test student credentials
const testEmail = "ai-student-test-1788967260888@b44test.edu";
const testPassword = "Test1234!";

// 1. Sign in as the test student
console.log("=== 1. Student Login ===");
const sb = createClient(url, anonKey, { auth: { persistSession: false } });
const { data: signIn, error: signInErr } = await sb.auth.signInWithPassword({
  email: testEmail,
  password: testPassword,
});

if (signInErr || !signIn.session) {
  console.error("❌ Login failed:", signInErr?.message);
  process.exit(1);
}

const token = signIn.session.access_token;
console.log("✅ Student logged in");
console.log("   User ID:", signIn.user.id);
console.log("   Token present:", !!token);

// 2. Verify the student can see their conversations (should be empty)
console.log("\n=== 2. Check Conversation List (should be empty) ===");
const sbAuthed = createClient(url, anonKey, {
  auth: { persistSession: false },
  global: { headers: { Authorization: `Bearer ${token}` } },
});
const { data: convs, error: convErr } = await sbAuthed
  .from("ai_conversations")
  .select("id, title, mode, created_at, updated_at")
  .order("updated_at", { ascending: false });
console.log(convErr ? `❌ Error: ${convErr.message}` : `✅ Conversations: ${convs?.length ?? 0}`);

// 3. Test the AI chat endpoint (math question)
console.log("\n=== 3. Test Math Question ===");
const mathPrompt = "Solve 2x + 7 = 19 and explain every step so an SS2 Nigerian student can easily understand and remember it.";

const mathResp = await fetch("http://localhost:8080/api/ai/chat", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Cookie: `spl-auth-token=${encodeURIComponent(token)}`,
  },
  body: JSON.stringify({
    conversationId: null,
    message: mathPrompt,
    mode: "Tutor",
    webResearch: false,
  }),
});

console.log("   Response status:", mathResp.status);
console.log("   Content-Type:", mathResp.headers.get("content-type"));

if (!mathResp.ok || !mathResp.body) {
  const errText = await mathResp.text();
  console.error("❌ AI chat failed:", errText.slice(0, 200));
  process.exit(1);
}

// Read the SSE stream
let mathResponse = "";
let mathSources = [];
let mathConvId = null;
let mathError = null;
const reader = mathResp.body.getReader();
const decoder = new TextDecoder();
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
      const payload = JSON.parse(line.slice(5).trim());
      if (payload.conversationId) mathConvId = payload.conversationId;
      if (payload.d) mathResponse += payload.d;
      if (payload.error) mathError = payload.error;
      if (payload.done) mathSources = payload.sources ?? [];
    } catch {}
  }
}

console.log("   Conversation ID:", mathConvId);
console.log("   Error:", mathError);
console.log("   Response length:", mathResponse.length);
console.log("   Sources:", mathSources.length);
console.log("\n   --- AI Response (first 2000 chars) ---");
console.log(mathResponse.slice(0, 2000));
console.log("\n   --- Response contains working? ---");
const hasSteps = /step\s*1|step\s*2/i.test(mathResponse);
const hasSubtract = /subtract|take away|minus|\-\s*7|2x\s*=\s*12/i.test(mathResponse);
const hasAnswer = /x\s*=\s*6/i.test(mathResponse);
const hasExplanation = /because|so|therefore|means that/i.test(mathResponse);
console.log("   Has step-by-step working:", hasSteps);
console.log("   Shows subtraction of 7:", hasSubtract);
console.log("   Contains x = 6:", hasAnswer);
console.log("   Has explanation:", hasExplanation);
