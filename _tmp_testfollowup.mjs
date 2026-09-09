import { createClient } from "@supabase/supabase-js";

const url = "https://qnixnrlqzpwyffkdxifs.supabase.co";
const anonKey = process.env.SUPABASE_ANON_KEY;

const testEmail = "ai-student-test-1788967260888@b44test.edu";
const testPassword = "Test1234!";

// Sign in
const sb = createClient(url, anonKey, { auth: { persistSession: false } });
const { data: signIn } = await sb.auth.signInWithPassword({ email: testEmail, password: testPassword });
const token = signIn.session.access_token;
const userId = signIn.user.id;
console.log("✅ Logged in as:", userId);

// Get the conversation ID from the previous test
const sbAuthed = createClient(url, anonKey, {
  auth: { persistSession: false },
  global: { headers: { Authorization: `Bearer ${token}` } },
});
const { data: convs } = await sbAuthed.from("ai_conversations").select("id, title").order("updated_at", { ascending: false });
const convId = convs?.[0]?.id;
console.log("✅ Conversation:", convId, `"${convs?.[0]?.title}"`);

// Load messages to verify persistence
const { data: messages } = await sbAuthed.from("ai_messages").select("role, content, sources").eq("conversation_id", convId).order("created_at", { ascending: true });
console.log(`✅ Messages persisted: ${messages?.length ?? 0} messages`);
messages?.forEach((m, i) => {
  const preview = m.content.slice(0, 80).replace(/\n/g, " ");
  console.log(`   ${i + 1}. [${m.role}] ${preview}...`);
});

// Test follow-up question in the same conversation
console.log("\n=== Follow-up Question ===");
const followUpResp = await fetch("http://localhost:8080/api/ai/chat", {
  method: "POST",
  headers: { "Content-Type": "application/json", Cookie: `spl-auth-token=${encodeURIComponent(token)}` },
  body: JSON.stringify({
    conversationId: convId,
    message: "Now solve 3x - 5 = 16 using the same method.",
    mode: "Tutor",
    webResearch: false,
  }),
});

let followUpText = "";
const reader = followUpResp.body.getReader();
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
      const p = JSON.parse(line.slice(5).trim());
      if (p.d) followUpText += p.d;
    } catch {}
  }
}

console.log("   Status:", followUpResp.status);
console.log("   Response length:", followUpText.length);
console.log("   Contains x = 7:", /x\s*=\s*7/.test(followUpText));
console.log("   Has step-by-step:", /step\s*1/i.test(followUpText));
console.log("   Response (first 500 chars):", followUpText.slice(0, 500));

// Verify persistence again
const { data: messages2 } = await sbAuthed.from("ai_messages").select("role, content").eq("conversation_id", convId).order("created_at", { ascending: true });
console.log(`\n✅ Messages after follow-up: ${messages2?.length ?? 0} (should be 4)`);
