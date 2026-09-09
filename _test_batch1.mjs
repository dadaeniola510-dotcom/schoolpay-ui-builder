/**
 * Batch 1: Core AI tests — math, school grounding, web research, action, quiz.
 * 5 calls with 4s gaps = 20s total, well within 20 RPM.
 */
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
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function streamChat(req) {
  const resp = await fetch("http://localhost:8080/api/ai/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: `spl-auth-token=${encodeURIComponent(token)}` },
    body: JSON.stringify(req),
  });
  let text = "", sources = [], error = null, convId = null;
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
    const t = await resp.text().catch(() => "");
    error = `HTTP ${resp.status}: ${t.slice(0, 150)}`;
  }
  return { text, sources, error, convId };
}

let passed = 0, failed = 0;
function check(name, ok, extra = "") {
  if (ok) { console.log(`  ✅ ${name} PASS${extra}`); passed++; }
  else { console.log(`  ❌ ${name} FAIL${extra}`); failed++; }
}

// 1. Math (Tutor mode)
console.log("\n=== 1. Math / Tutor Mode ===");
const t0 = Date.now();
const math = await streamChat({ conversationId: null, message: "Solve 2x + 7 = 19 step by step.", mode: "Tutor" });
console.log(`   Time: ${Date.now()-t0}ms, Len: ${math.text.length}, Error: ${math.error}`);
check("Math response received", math.text.length > 50 && !math.error);
check("Math shows steps", /step\s*1|step\s*2/i.test(math.text));
check("Math answer x=6", /x\s*=\s*6/i.test(math.text));
console.log(`   Preview: "${math.text.slice(0, 200)}..."`);
const mathConvId = math.convId;
await sleep(4000);

// 2. School material grounding (Tutor mode, no web research)
console.log("\n=== 2. School Material Grounding (photosynthesis note) ===");
const t1 = Date.now();
const grounding = await streamChat({
  conversationId: null,
  message: "Based on my notes, what is the general equation for photosynthesis and what are the two stages?",
  mode: "Tutor",
});
console.log(`   Time: ${Date.now()-t1}ms, Len: ${grounding.text.length}, Error: ${grounding.error}`);
check("Grounding response received", grounding.text.length > 50 && !grounding.error);
const mentionsNotes = /your notes|based on your notes|from your notes/i.test(grounding.text);
check("References school notes", mentionsNotes);
const mentionsEquation = /6co2|6h2o|c6h12o6|6o2|co2.*h2o/i.test(grounding.text);
check("Contains photosynthesis equation", mentionsEquation);
const mentionsStages = /light-dependent|calvin cycle|thylakoid|stroma|light reaction/i.test(grounding.text);
check("Mentions the two stages", mentionsStages);
console.log(`   Preview: "${grounding.text.slice(0, 300)}..."`);
await sleep(4000);

// 3. Web Research (Research mode with google_search)
console.log("\n=== 3. Web Research Mode ===");
const t2 = Date.now();
const research = await streamChat({
  conversationId: null,
  message: "What are the main causes of climate change? Use reliable sources.",
  mode: "Research",
  webResearch: true,
});
console.log(`   Time: ${Date.now()-t2}ms, Len: ${research.text.length}, Error: ${research.error}`);
console.log(`   Sources: ${research.sources.length}`);
if (research.sources.length > 0) {
  console.log(`   Source URLs: ${research.sources.map(s => s.uri).join(", ")}`);
}
check("Research response received", research.text.length > 50 && !research.error);
check("Research has sources", research.sources.length > 0, ` (${research.sources.length} sources)`);
check("Source URLs are real", research.sources.length > 0 && research.sources.every(s => s.uri?.startsWith("http")));
console.log(`   Preview: "${research.text.slice(0, 300)}..."`);
await sleep(4000);

// 4. Quick action: Explain Simpler
console.log("\n=== 4. Quick Action: Explain Simpler ===");
const t3 = Date.now();
const simpler = await streamChat({ conversationId: mathConvId, message: "", action: "simpler", mode: "Tutor" });
console.log(`   Time: ${Date.now()-t3}ms, Len: ${simpler.text.length}, Error: ${simpler.error}`);
check("Simpler action response received", simpler.text.length > 30 && !simpler.error);
console.log(`   Preview: "${simpler.text.slice(0, 200)}..."`);
await sleep(4000);

// 5. Quiz Mode
console.log("\n=== 5. Quiz Mode ===");
const t4 = Date.now();
const quiz = await streamChat({
  conversationId: null,
  message: "Quiz me on basic algebra. Ask one question.",
  mode: "Quiz",
});
console.log(`   Time: ${Date.now()-t4}ms, Len: ${quiz.text.length}, Error: ${quiz.error}`);
check("Quiz response received", quiz.text.length > 30 && !quiz.error);
check("Quiz has a question", /\?/.test(quiz.text));
console.log(`   Preview: "${quiz.text.slice(0, 300)}..."`);

console.log(`\n${"=".repeat(50)}`);
console.log(`BATCH 1: ${passed} passed, ${failed} failed`);
console.log(`${"=".repeat(50)}`);
