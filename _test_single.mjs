import { createClient } from "@supabase/supabase-js";
const url = "https://qnixnrlqzpwyffkdxifs.supabase.co";
const anonKey = process.env.SUPABASE_ANON_KEY;
const sb = createClient(url, anonKey, { auth: { persistSession: false } });
const { data: signIn } = await sb.auth.signInWithPassword({
  email: "ai-student-test-1788967260888@b44test.edu",
  password: "Test1234!",
});
const token = signIn.session.access_token;
console.log("✅ Logged in");

const t0 = Date.now();
const resp = await fetch("http://localhost:8080/api/ai/chat", {
  method: "POST",
  headers: { "Content-Type": "application/json", Cookie: `spl-auth-token=${encodeURIComponent(token)}` },
  body: JSON.stringify({ conversationId: null, message: "What is 2+2?", mode: "Tutor" }),
});
console.log(`Status: ${resp.status}, Time: ${Date.now() - t0}ms`);

let text = "";
if (resp.ok && resp.body) {
  const reader = resp.body.getReader();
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
        if (p.d) text += p.d;
        if (p.error) console.log("Error:", p.error);
        if (p.conversationId) console.log("ConvId:", p.conversationId);
      } catch {}
    }
  }
}
console.log(`Total time: ${Date.now() - t0}ms`);
console.log(`Response length: ${text.length}`);
console.log(`Response: ${text.slice(0, 500)}`);
