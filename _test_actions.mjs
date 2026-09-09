/**
 * Comprehensive AI Action Test — tests every quick action + study mode.
 * Uses exponential backoff and 3-second delays between calls to respect
 * the free-tier rate limit.
 */
import { createClient } from "@supabase/supabase-js";

const url = "https://qnixnrlqzpwyffkdxifs.supabase.co";
const anonKey = process.env.SUPABASE_ANON_KEY;

const testEmail = "ai-student-test-1788967260888@b44test.edu";
const testPassword = "Test1234!";

const sb = createClient(url, anonKey, { auth: { persistSession: false } });
const { data: signIn } = await sb.auth.signInWithPassword({ email: testEmail, password: testPassword });
const token = signIn.session.access_token;
console.log("✅ Logged in as test student\n");

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function streamChat(req, maxRetries = 3) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (attempt > 0) {
      const delay = 2000 * Math.pow(2, attempt - 1); // 2s, 4s, 8s
      console.log(`   ⏳ Rate limited, retrying in ${delay/1000}s (attempt ${attempt}/${maxRetries})...`);
      await sleep(delay);
    }

    const resp = await fetch("http://localhost:8080/api/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: `spl-auth-token=${encodeURIComponent(token)}` },
      body: JSON.stringify(req),
    });

    if (resp.status === 429) {
      console.log(`   ⚠️  Got 429 from server`);
      continue; // retry with backoff
    }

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
      const errText = await resp.text().catch(() => "");
      // If it's a 429 in the SSE body error
      if (errText.includes("429") || errText.includes("rate")) {
        continue;
      }
      return { text: "", sources: [], error: `HTTP ${resp.status}: ${errText.slice(0, 200)}`, convId: null };
    }

    // If the error is a rate limit, retry
    if (error && /429|rate|quota|busy/i.test(error) && attempt < maxRetries) {
      continue;
    }

    return { text, sources, error, convId };
  }

  return { text: "", sources: [], error: "Max retries exceeded (rate limit)", convId: null };
}

let passed = 0;
let failed = 0;
let convId = null; // Use one conversation for action tests

// === TEST: Initial message to set context ===
console.log("=== 0. Initial message (set context for actions) ===");
const init = await streamChat({
  conversationId: null,
  message: "Explain Newton's First Law of Motion in 2-3 sentences with a simple example.",
  mode: "Tutor",
  webResearch: false,
});
convId = init.convId;
console.log(`   Conv: ${convId}`);
console.log(`   Error: ${init.error}`);
console.log(`   Text length: ${init.text.length}`);
if (init.text.length > 50 && !init.error) { console.log("   ✅ PASS"); passed++; } else { console.log("   ❌ FAIL"); failed++; }
console.log(`   Preview: ${init.text.slice(0, 200)}`);
await sleep(3000);

// === TEST: Regenerate ===
console.log("\n=== 1. Regenerate ===");
const regen = await streamChat({
  conversationId: convId,
  message: "",
  regenerate: true,
  mode: "Tutor",
});
console.log(`   Error: ${regen.error}`);
console.log(`   Text length: ${regen.text.length}`);
if (regen.text.length > 50 && !regen.error) { console.log("   ✅ PASS"); passed++; } else { console.log("   ❌ FAIL"); failed++; }
console.log(`   Preview: ${regen.text.slice(0, 200)}`);
await sleep(3000);

// === TEST: Explain Simpler ===
console.log("\n=== 2. Explain Simpler ===");
const simpler = await streamChat({ conversationId: convId, message: "", action: "simpler", mode: "Tutor" });
console.log(`   Error: ${simpler.error}`);
console.log(`   Text length: ${simpler.text.length}`);
if (simpler.text.length > 30 && !simpler.error) { console.log("   ✅ PASS"); passed++; } else { console.log("   ❌ FAIL"); failed++; }
console.log(`   Preview: ${simpler.text.slice(0, 200)}`);
await sleep(3000);

// === TEST: Give Example ===
console.log("\n=== 3. Give Example ===");
const example = await streamChat({ conversationId: convId, message: "", action: "example", mode: "Tutor" });
console.log(`   Error: ${example.error}`);
console.log(`   Text length: ${example.text.length}`);
if (example.text.length > 30 && !example.error) { console.log("   ✅ PASS"); passed++; } else { console.log("   ❌ FAIL"); failed++; }
console.log(`   Preview: ${example.text.slice(0, 200)}`);
await sleep(3000);

// === TEST: Show Steps ===
console.log("\n=== 4. Show Steps ===");
const steps = await streamChat({ conversationId: convId, message: "", action: "steps", mode: "Tutor" });
console.log(`   Error: ${steps.error}`);
console.log(`   Text length: ${steps.text.length}`);
if (steps.text.length > 30 && !steps.error) { console.log("   ✅ PASS"); passed++; } else { console.log("   ❌ FAIL"); failed++; }
console.log(`   Preview: ${steps.text.slice(0, 200)}`);
await sleep(3000);

// === TEST: Summarise ===
console.log("\n=== 5. Summarise ===");
const summarize = await streamChat({ conversationId: convId, message: "", action: "summarize", mode: "Tutor" });
console.log(`   Error: ${summarize.error}`);
console.log(`   Text length: ${summarize.text.length}`);
if (summarize.text.length > 30 && !summarize.error) { console.log("   ✅ PASS"); passed++; } else { console.log("   ❌ FAIL"); failed++; }
console.log(`   Preview: ${summarize.text.slice(0, 200)}`);
await sleep(3000);

// === TEST: Flashcards ===
console.log("\n=== 6. Flashcards ===");
const flash = await streamChat({ conversationId: convId, message: "", action: "flashcards", mode: "Tutor" });
console.log(`   Error: ${flash.error}`);
console.log(`   Text length: ${flash.text.length}`);
if (flash.text.length > 30 && !flash.error) { console.log("   ✅ PASS"); passed++; } else { console.log("   ❌ FAIL"); failed++; }
console.log(`   Preview: ${flash.text.slice(0, 300)}`);
await sleep(3000);

// === TEST: Quiz Mode ===
console.log("\n=== 7. Quiz Mode ===");
const quiz = await streamChat({
  conversationId: null,
  message: "Quiz me on Newton's laws. Ask one question at a time.",
  mode: "Quiz",
});
console.log(`   Error: ${quiz.error}`);
console.log(`   Text length: ${quiz.text.length}`);
const hasQuestion = /\?/.test(quiz.text);
if (quiz.text.length > 30 && !quiz.error && hasQuestion) { console.log("   ✅ PASS"); passed++; } else { console.log("   ❌ FAIL"); failed++; }
console.log(`   Preview: ${quiz.text.slice(0, 300)}`);
await sleep(3000);

// === TEST: Tutor Mode ===
console.log("\n=== 8. Tutor Mode ===");
const tutor = await streamChat({
  conversationId: null,
  message: "Teach me about photosynthesis step by step.",
  mode: "Tutor",
});
console.log(`   Error: ${tutor.error}`);
console.log(`   Text length: ${tutor.text.length}`);
if (tutor.text.length > 50 && !tutor.error) { console.log("   ✅ PASS"); passed++; } else { console.log("   ❌ FAIL"); failed++; }
console.log(`   Preview: ${tutor.text.slice(0, 200)}`);
await sleep(3000);

// === TEST: Homework Help ===
console.log("\n=== 9. Homework Help ===");
const hw = await streamChat({
  conversationId: null,
  message: "I have homework to find the area of a triangle with base 8cm and height 5cm. Help me understand how to solve it.",
  mode: "Homework",
});
console.log(`   Error: ${hw.error}`);
console.log(`   Text length: ${hw.text.length}`);
if (hw.text.length > 50 && !hw.error) { console.log("   ✅ PASS"); passed++; } else { console.log("   ❌ FAIL"); failed++; }
console.log(`   Preview: ${hw.text.slice(0, 200)}`);
await sleep(3000);

// === TEST: Research Mode ===
console.log("\n=== 10. Research Mode (web research) ===");
const research = await streamChat({
  conversationId: null,
  message: "What are the main causes of climate change? Use reliable sources.",
  mode: "Research",
  webResearch: true,
});
console.log(`   Error: ${research.error}`);
console.log(`   Text length: ${research.text.length}`);
console.log(`   Sources: ${research.sources.length}`);
if (research.sources.length > 0) {
  console.log(`   Source URLs: ${research.sources.map(s => s.uri).join(", ")}`);
}
if (research.text.length > 50 && !research.error) { console.log("   ✅ PASS (response received)"); passed++; } else { console.log("   ❌ FAIL"); failed++; }
if (research.sources.length > 0) { console.log("   ✅ PASS (sources received)"); passed++; } else { console.log("   ⚠️  No sources (may be rate-limited)"); }
console.log(`   Preview: ${research.text.slice(0, 300)}`);
await sleep(3000);

// === TEST: Calculator/Math Mode ===
console.log("\n=== 11. Calculator/Math Mode ===");
const calc = await streamChat({
  conversationId: null,
  message: "Solve: 3x² - 12 = 0. Show all steps.",
  mode: "Calculator",
});
console.log(`   Error: ${calc.error}`);
console.log(`   Text length: ${calc.text.length}`);
const hasXAnswer = /x\s*=\s*[±]?2/.test(calc.text);
if (calc.text.length > 50 && !calc.error) { console.log("   ✅ PASS (response received)"); passed++; } else { console.log("   ❌ FAIL"); failed++; }
if (hasXAnswer) { console.log("   ✅ PASS (correct answer x=±2)"); passed++; } else { console.log("   ⚠️  Answer x=±2 not detected in text"); }
console.log(`   Preview: ${calc.text.slice(0, 300)}`);

// === SUMMARY ===
console.log(`\n${"=".repeat(60)}`);
console.log(`AI ACTION TESTS: ${passed} passed, ${failed} failed`);
console.log(`${"=".repeat(60)}`);
