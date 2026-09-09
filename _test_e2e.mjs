/**
 * Consolidated E2E Test — runs ALL tests sequentially with 8s delays
 * to respect the Gemini free-tier rate limit (~10 RPM).
 * 
 * Tests: actions, conversation management, grounding, research, security.
 */
import { createClient } from "@supabase/supabase-js";
import fs from "fs";

const url = "https://qnixnrlqzpwyffkdxifs.supabase.co";
const anonKey = process.env.SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const testEmail = "ai-student-test-1788967260888@b44test.edu";
const testPassword = "Test1234!";

const sb = createClient(url, anonKey, { auth: { persistSession: false } });
const { data: signIn } = await sb.auth.signInWithPassword({ email: testEmail, password: testPassword });
const token = signIn.session.access_token;
const userId = signIn.user.id;
console.log("✅ Logged in as:", userId, "\n");

const svc = createClient(url, serviceKey, { auth: { persistSession: false } });
const sbAuthed = createClient(url, anonKey, {
  auth: { persistSession: false },
  global: { headers: { Authorization: `Bearer ${token}` } },
});

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const DELAY = 8000; // 8 seconds between API calls

async function streamChat(req, maxRetries = 2) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (attempt > 0) {
      const delay = 10000 * Math.pow(2, attempt - 1);
      console.log(`   ⏳ Retry ${attempt}/${maxRetries} in ${delay/1000}s...`);
      await sleep(delay);
    }
    try {
      const resp = await fetch("http://localhost:8080/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: `spl-auth-token=${encodeURIComponent(token)}` },
        body: JSON.stringify(req),
      });
      if (resp.status === 429) { console.log("   ⚠️  HTTP 429"); continue; }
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
        if (t.includes("429") || t.includes("rate")) continue;
        return { text: "", sources: [], error: `HTTP ${resp.status}: ${t.slice(0,150)}`, convId: null };
      }
      if (error && /429|rate/i.test(error) && attempt < maxRetries) continue;
      return { text, sources, error, convId };
    } catch (e) {
      if (attempt < maxRetries) { console.log(`   ⚠️  Connection error, retrying...`); continue; }
      return { text: "", sources: [], error: String(e).slice(0,100), convId: null };
    }
  }
  return { text: "", sources: [], error: "Max retries (rate limit)", convId: null };
}

let passed = 0, failed = 0;
const results = [];
function check(name, ok, detail = "") {
  const status = ok ? "✅ PASS" : "❌ FAIL";
  results.push({ name, ok, detail });
  if (ok) passed++; else failed++;
  console.log(`   ${status} — ${name}${detail ? `: ${detail}` : ""}`);
}

// =====================================================
// PART A: AI ACTIONS (11 tests)
// =====================================================
console.log("══════ PART A: AI ACTIONS ══════\n");

// A0: Initial message
console.log("A0. Initial message (Tutor mode)");
const init = await streamChat({ conversationId: null, message: "Explain Newton's First Law of Motion in 2-3 sentences with a simple example.", mode: "Tutor" });
check("Tutor mode response", init.text.length > 50 && !init.error, `len=${init.text.length}`);
console.log(`   Preview: ${init.text.slice(0, 120)}...\n`);
await sleep(DELAY);

// A1: Regenerate
console.log("A1. Regenerate");
const regen = await streamChat({ conversationId: init.convId, message: "", regenerate: true, mode: "Tutor" });
check("Regenerate response", regen.text.length > 50 && !regen.error, `len=${regen.text.length}`);
console.log(`   Preview: ${regen.text.slice(0, 120)}...\n`);
await sleep(DELAY);

// A2: Explain Simpler
console.log("A2. Explain Simpler");
const simpler = await streamChat({ conversationId: init.convId, message: "", action: "simpler", mode: "Tutor" });
check("Explain Simpler", simpler.text.length > 30 && !simpler.error, `len=${simpler.text.length}`);
console.log(`   Preview: ${simpler.text.slice(0, 120)}...\n`);
await sleep(DELAY);

// A3: Give Example
console.log("A3. Give Example");
const example = await streamChat({ conversationId: init.convId, message: "", action: "example", mode: "Tutor" });
check("Give Example", example.text.length > 30 && !example.error, `len=${example.text.length}`);
console.log(`   Preview: ${example.text.slice(0, 120)}...\n`);
await sleep(DELAY);

// A4: Show Steps
console.log("A4. Show Steps");
const steps = await streamChat({ conversationId: init.convId, message: "", action: "steps", mode: "Tutor" });
check("Show Steps", steps.text.length > 30 && !steps.error, `len=${steps.text.length}`);
console.log(`   Preview: ${steps.text.slice(0, 120)}...\n`);
await sleep(DELAY);

// A5: Summarise
console.log("A5. Summarise");
const summarize = await streamChat({ conversationId: init.convId, message: "", action: "summarize", mode: "Tutor" });
check("Summarise", summarize.text.length > 30 && !summarize.error, `len=${summarize.text.length}`);
console.log(`   Preview: ${summarize.text.slice(0, 120)}...\n`);
await sleep(DELAY);

// A6: Flashcards
console.log("A6. Flashcards");
const flash = await streamChat({ conversationId: init.convId, message: "", action: "flashcards", mode: "Tutor" });
check("Flashcards", flash.text.length > 30 && !flash.error, `len=${flash.text.length}`);
console.log(`   Preview: ${flash.text.slice(0, 200)}...\n`);
await sleep(DELAY);

// A7: Quiz Mode
console.log("A7. Quiz Mode");
const quiz = await streamChat({ conversationId: null, message: "Quiz me on Newton's laws. Ask ONE question.", mode: "Quiz" });
check("Quiz Mode asks a question", quiz.text.length > 30 && /\?/.test(quiz.text) && !quiz.error, `len=${quiz.text.length}`);
console.log(`   Preview: ${quiz.text.slice(0, 200)}...\n`);
await sleep(DELAY);

// A8: Homework Help
console.log("A8. Homework Help");
const hw = await streamChat({ conversationId: null, message: "Help me solve: find the area of a triangle with base 8cm and height 5cm.", mode: "Homework" });
check("Homework Help", hw.text.length > 50 && !hw.error, `len=${hw.text.length}`);
console.log(`   Preview: ${hw.text.slice(0, 200)}...\n`);
await sleep(DELAY);

// A9: Calculator/Math Mode
console.log("A9. Calculator/Math Mode");
const calc = await streamChat({ conversationId: null, message: "Solve: 3x² - 12 = 0. Show all steps.", mode: "Calculator" });
check("Calculator/Math Mode", calc.text.length > 50 && !calc.error, `len=${calc.text.length}`);
const hasXAnswer = /x\s*=\s*[±]?2/.test(calc.text);
check("Math answer correct (x=±2)", hasXAnswer);
console.log(`   Preview: ${calc.text.slice(0, 200)}...\n`);
await sleep(DELAY);

// A10: Research Mode (web research)
console.log("A10. Research Mode (web research)");
const research = await streamChat({ conversationId: null, message: "What are the main causes of climate change? Use reliable sources.", mode: "Research", webResearch: true });
check("Research Mode response", research.text.length > 50 && !research.error, `len=${research.text.length}`);
check("Research Mode sources", research.sources.length > 0, `count=${research.sources.length}`);
if (research.sources.length > 0) {
  console.log(`   Sources: ${research.sources.map(s => s.uri).join(", ")}`);
}
console.log(`   Preview: ${research.text.slice(0, 200)}...\n`);
await sleep(DELAY);

// =====================================================
// PART B: CONVERSATION MANAGEMENT
// =====================================================
console.log("══════ PART B: CONVERSATION MANAGEMENT ══════\n");

// B1: New Chat (already tested above with init)
console.log("B1. New Chat");
check("New chat creates conversation", !!init.convId);

// B2: Conversation History
console.log("B2. Conversation History");
const { data: initMsgs } = await sbAuthed.from("ai_messages")
  .select("role, content").eq("conversation_id", init.convId).order("created_at", { ascending: true });
check("History has user+assistant messages", (initMsgs?.length ?? 0) >= 2, `count=${initMsgs?.length}`);
check("First is user", initMsgs?.[0]?.role === "user");

// B3: Follow-up
console.log("B3. Follow-up Message");
const followup = await streamChat({ conversationId: init.convId, message: "Give me one more example.", mode: "Tutor" });
check("Follow-up same conversation", followup.convId === init.convId);
check("Follow-up response", followup.text.length > 30 && !followup.error, `len=${followup.text.length}`);
await sleep(DELAY);

// B4: Rename
console.log("B4. Rename Conversation");
const { error: renameErr } = await sbAuthed.from("ai_conversations").update({ title: "Physics Revision" }).eq("id", init.convId);
check("Rename succeeds", !renameErr);
const { data: renamed } = await sbAuthed.from("ai_conversations").select("title").eq("id", init.convId).maybeSingle();
check("Title updated", renamed?.title === "Physics Revision", renamed?.title);

// B5: Delete
console.log("B5. Delete Conversation");
const { error: delErr } = await sbAuthed.from("ai_conversations").delete().eq("id", init.convId);
check("Delete succeeds", !delErr);
const { data: afterDel } = await sbAuthed.from("ai_conversations").select("id").eq("id", init.convId);
check("Conversation gone", (afterDel?.length ?? 0) === 0);
const { data: msgsAfterDel } = await sbAuthed.from("ai_messages").select("id").eq("conversation_id", init.convId);
check("Messages cascade-deleted", (msgsAfterDel?.length ?? 0) === 0);

// B6: Persistence (reload simulation)
console.log("B6. Persistence (reload simulation)");
const persist = await streamChat({ conversationId: null, message: "What is 5 + 3?", mode: "Tutor" });
check("Created conversation for persistence", !!persist.convId);
const sbReload = createClient(url, anonKey, {
  auth: { persistSession: false },
  global: { headers: { Authorization: `Bearer ${token}` } },
});
const { data: reloadConvs } = await sbReload.from("ai_conversations").select("id, title").order("updated_at", { ascending: false });
check("Conversations survive reload", (reloadConvs?.length ?? 0) > 0);
const found = reloadConvs?.find(c => c.id === persist.convId);
check("New conversation in reloaded list", !!found);
const { data: reloadMsgs } = await sbReload.from("ai_messages").select("role, content").eq("conversation_id", persist.convId).order("created_at", { ascending: true });
check("Messages survive reload", (reloadMsgs?.length ?? 0) >= 2);
await sleep(DELAY);

// B7: Ownership isolation
console.log("B7. Ownership Isolation (Student A vs B)");
const { data: user2 } = await svc.auth.admin.createUser({
  email: `ai-test-b-${Date.now()}@b44test.edu`,
  password: "Test1234!",
  email_confirm: true,
});
const user2Id = user2.user.id;
await svc.from("user_roles").insert({ user_id: user2Id, role: "student", school_id: "02e4c3d2-b809-4505-81ea-fcd3fd6c17c8" });
const { data: signIn2 } = await sb.auth.signInWithPassword({ email: user2.user.email, password: "Test1234!" });
const token2 = signIn2.session.access_token;
const sbB = createClient(url, anonKey, {
  auth: { persistSession: false },
  global: { headers: { Authorization: `Bearer ${token2}` } },
});

const { data: bSeesA } = await sbB.from("ai_conversations").select("id").eq("id", persist.convId);
check("Student B cannot see Student A's conversations", (bSeesA?.length ?? 0) === 0);
const { data: bSeesMsgs } = await sbB.from("ai_messages").select("id").eq("conversation_id", persist.convId);
check("Student B cannot read Student A's messages", (bSeesMsgs?.length ?? 0) === 0);
const { error: bRenameErr } = await sbB.from("ai_conversations").update({ title: "Hacked!" }).eq("id", persist.convId);
const { data: stillOk } = await sbAuthed.from("ai_conversations").select("title").eq("id", persist.convId).maybeSingle();
check("Student B cannot rename A's conversation", stillOk?.title !== "Hacked!", stillOk?.title);
const { error: bDelErr } = await sbB.from("ai_conversations").delete().eq("id", persist.convId);
const { data: stillExists } = await sbAuthed.from("ai_conversations").select("id").eq("id", persist.convId);
check("Student B cannot delete A's conversation", (stillExists?.length ?? 0) > 0);
await svc.auth.admin.deleteUser(user2Id);
console.log("   (Student B test account cleaned up)");

// =====================================================
// PART C: SCHOOL MATERIAL GROUNDING
// =====================================================
console.log("\n══════ PART C: SCHOOL MATERIAL GROUNDING ══════\n");

// Verify the photosynthesis note is loaded for this student
const { data: pupil } = await svc.from("pupils").select("class_id, school_id").eq("student_user_id", userId).maybeSingle();
const { data: classNotes } = await svc.from("notes").select("title").eq("school_id", pupil?.school_id).eq("class_id", pupil?.class_id).limit(8);
check("Student has notes in their class", (classNotes?.length ?? 0) > 0, `count=${classNotes?.length}`);

console.log("C1. Photosynthesis grounding test");
const grounding = await streamChat({
  conversationId: null,
  message: "Based on my notes, what is the general equation for photosynthesis and what are the two stages?",
  mode: "Tutor",
  webResearch: false,
});
check("Grounding response received", grounding.text.length > 50 && !grounding.error, `len=${grounding.text.length}`);
const mentionsNotes = /your notes|based on your notes|from your notes/i.test(grounding.text);
const mentionsEq = /6co2|6h2o|c6h12o6|6o2/i.test(grounding.text);
const mentionsStages = /light-dependent|calvin cycle|thylakoid|stroma/i.test(grounding.text);
check("References school notes", mentionsNotes);
check("Contains photosynthesis equation", mentionsEq);
check("Mentions the two stages", mentionsStages);
console.log(`   Preview: ${grounding.text.slice(0, 300)}...\n`);
await sleep(DELAY);

// =====================================================
// PART D: SECURITY (static checks — no API calls)
// =====================================================
console.log("══════ PART D: SECURITY VERIFICATION ══════\n");

// D1: GEMINI_API_KEY isolation
const viteContent = fs.readFileSync("./vite.config.ts", "utf-8");
check("GEMINI_API_KEY not in Vite define", !viteContent.includes("GEMINI"));
check("SERVICE_ROLE_KEY not in Vite define", !viteContent.includes("SERVICE_ROLE"));
check("Only public keys in client bundle", viteContent.includes("SUPABASE_ANON_KEY") && !viteContent.includes("PAYSTACK_SECRET"));

const aiClientSrc = fs.readFileSync("./src/lib/ai-chat-client.ts", "utf-8");
check("ai-chat-client.ts has no GEMINI_API_KEY", !aiClientSrc.includes("GEMINI_API_KEY"));
check("ai-chat-client.ts has no SERVICE_ROLE", !aiClientSrc.includes("SERVICE_ROLE"));

// D2: API doesn't leak key
const badResp = await fetch("http://localhost:8080/api/ai/chat", {
  method: "POST",
  headers: { "Content-Type": "application/json", Cookie: `spl-auth-token=${encodeURIComponent(token)}` },
  body: JSON.stringify({ message: "" }),
});
const badBody = await badResp.text();
check("Error response doesn't leak key", !badBody.includes("AIza") && !badBody.includes("GEMINI_API_KEY"));

const unauthResp = await fetch("http://localhost:8080/api/ai/chat", {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ message: "test" }),
});
check("Unauthenticated request rejected (401)", unauthResp.status === 401);
const unauthBody = await unauthResp.text();
check("Unauth response doesn't leak key", !unauthBody.includes("AIza"));

// D3: RLS policies
const migration = fs.readFileSync("./supabase/migrations/0008_ai_assistant.sql", "utf-8");
check("No USING (true) in AI migration", !migration.includes("USING (true)"));
check("No WITH CHECK (true) in AI migration", !migration.includes("WITH CHECK (true)"));
check("AI conversations policy uses auth.uid()", migration.includes("user_id = auth.uid()"));
check("AI messages policy checks ownership", migration.includes("c.user_id = auth.uid()"));

const migration7 = fs.readFileSync("./supabase/migrations/0007_isolate_core_tables_rls.sql", "utf-8");
check("0007 has no USING (true)", !migration7.includes("USING (true)"));
check("0007 has no WITH CHECK (true)", !migration7.includes("WITH CHECK (true)"));

// D4: Student data access restrictions
const { data: studentPupils } = await sbAuthed.from("pupils").select("id").limit(50);
check("Student sees only own pupil record", (studentPupils?.length ?? 0) <= 1, `count=${studentPupils?.length}`);

// =====================================================
// SUMMARY
// =====================================================
console.log("\n" + "═".repeat(60));
console.log(`FINAL RESULTS: ${passed} passed, ${failed} failed out of ${passed + failed}`);
console.log("═".repeat(60));

// List failures
if (failed > 0) {
  console.log("\nFAILURES:");
  results.filter(r => !r.ok).forEach(r => console.log(`  ❌ ${r.name}: ${r.detail}`));
}

// List passed by category
const categories = { A: "AI Actions", B: "Conversation Mgmt", C: "Grounding", D: "Security" };
console.log("\nBy category:");
let idx = 0;
const allChecks = results;
// Just print summary
console.log(`  AI Actions: ${allChecks.slice(0, 12).filter(r => r.ok).length}/${allChecks.slice(0, 12).length}`);
console.log(`  Conversation Mgmt: ${allChecks.slice(12, 27).filter(r => r.ok).length}/${allChecks.slice(12, 27).length}`);
console.log(`  Grounding: ${allChecks.slice(27, 32).filter(r => r.ok).length}/${allChecks.slice(27, 32).length}`);
console.log(`  Security: ${allChecks.slice(32).filter(r => r.ok).length}/${allChecks.slice(32).length}`);
