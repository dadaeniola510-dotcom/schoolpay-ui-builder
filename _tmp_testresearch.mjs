import { createClient } from "@supabase/supabase-js";

const url = "https://qnixnrlqzpwyffkdxifs.supabase.co";
const anonKey = process.env.SUPABASE_ANON_KEY;

const testEmail = "ai-student-test-1788967260888@b44test.edu";
const testPassword = "Test1234!";

// Sign in
const sb = createClient(url, anonKey, { auth: { persistSession: false } });
const { data: signIn } = await sb.auth.signInWithPassword({ email: testEmail, password: testPassword });
const token = signIn.session.access_token;

async function streamChat(req) {
  const resp = await fetch("http://localhost:8080/api/ai/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: `spl-auth-token=${encodeURIComponent(token)}` },
    body: JSON.stringify(req),
  });
  let text = "";
  let sources = [];
  let error = null;
  let convId = null;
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
          if (p.conversationId) convId = p.conversationId;
          if (p.d) text += p.d;
          if (p.error) error = p.error;
          if (p.done) sources = p.sources ?? [];
        } catch {}
      }
    }
  } else {
    error = `HTTP ${resp.status}`;
  }
  return { text, sources, error, convId, status: resp.status };
}

// === TEST 1: Web Research ===
console.log("=== Web Research Test ===");
console.log('Question: "Research the causes of climate change and explain them simply. Use reliable sources and show me the sources you used."');

const research = await streamChat({
  conversationId: null,
  message: "Research the causes of climate change and explain them simply. Use reliable sources and show me the sources you used.",
  mode: "Research",
  webResearch: true,
});

console.log("   Status:", research.status);
console.log("   Error:", research.error);
console.log("   Response length:", research.text.length);
console.log("   Sources count:", research.sources.length);
console.log("   Sources:", research.sources.map(s => s.title?.slice(0, 50)));
console.log("   Has source URLs:", research.sources.every(s => s.uri?.startsWith("http")));
console.log("\n   Response (first 1500 chars):");
console.log(research.text.slice(0, 1500));

// === TEST 2: School Material Grounding ===
console.log("\n\n=== School Material Grounding Test ===");
console.log('Question: "Based on my notes, what is the general equation for photosynthesis and what are the two stages?"');

const grounding = await streamChat({
  conversationId: null,
  message: "Based on my notes, what is the general equation for photosynthesis and what are the two stages?",
  mode: "Tutor",
  webResearch: false,
});

console.log("   Status:", grounding.status);
console.log("   Error:", grounding.error);
console.log("   Response length:", grounding.text.length);
console.log("\n   Response (first 1500 chars):");
console.log(grounding.text.slice(0, 1500));

// Check if the response references the school notes
const mentionsNotes = /your notes|based on your notes|from your notes/i.test(grounding.text);
const mentionsEquation = /6co2|6h2o|c6h12o6|6o2/i.test(grounding.text);
const mentionsStages = /light-dependent|calvin cycle|thylakoid|stroma/i.test(grounding.text);
console.log("\n   References school notes:", mentionsNotes);
console.log("   Contains photosynthesis equation:", mentionsEquation);
console.log("   Mentions the two stages:", mentionsStages);
