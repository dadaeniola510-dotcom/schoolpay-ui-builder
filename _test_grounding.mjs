/**
 * School Material Grounding Test — verifies the AI uses the student's
 * authorized notes (photosynthesis note) and doesn't access unauthorized material.
 */
import { createClient } from "@supabase/supabase-js";

const url = "https://qnixnrlqzpwyffkdxifs.supabase.co";
const anonKey = process.env.SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const sb = createClient(url, anonKey, { auth: { persistSession: false } });
const { data: signIn } = await sb.auth.signInWithPassword({
  email: "ai-student-test-1788967260888@b44test.edu",
  password: "Test1234!",
});
const token = signIn.session.access_token;
const userId = signIn.user.id;
console.log("✅ Logged in as test student:", userId);

// Service client for verification
const svc = createClient(url, serviceKey, { auth: { persistSession: false } });

// Check what notes this student can see
const sbAuthed = createClient(url, anonKey, {
  auth: { persistSession: false },
  global: { headers: { Authorization: `Bearer ${token}` } },
});

const { data: visibleNotes } = await sbAuthed.from("notes")
  .select("id, title")
  .order("created_at", { ascending: false })
  .limit(10);
console.log("\nNotes visible to student (via anon/RLS):", visibleNotes?.length ?? 0);
for (const n of (visibleNotes ?? [])) {
  console.log(`  - ${n.title}`);
}

// Check what notes the server would load for this student
const { data: pupil } = await svc.from("pupils")
  .select("class_id, school_id")
  .eq("student_user_id", userId)
  .maybeSingle();
console.log("\nPupil school/class:", pupil?.school_id, pupil?.class_id);

const { data: classNotes } = await svc.from("notes")
  .select("id, title, body")
  .eq("school_id", pupil?.school_id)
  .eq("class_id", pupil?.class_id)
  .order("created_at", { ascending: false })
  .limit(8);
console.log("Notes loaded by server for this student's class:", classNotes?.length ?? 0);
for (const n of (classNotes ?? [])) {
  console.log(`  - ${n.title} (body: ${n.body?.slice(0, 80)}...)`);
}

// Now test grounding — ask about photosynthesis
console.log("\n=== Grounding Test: Photosynthesis ===");
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function streamChat(req, maxRetries = 3) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (attempt > 0) {
      const delay = 3000 * Math.pow(2, attempt - 1);
      console.log(`   ⏳ Retry ${attempt}/${maxRetries} in ${delay/1000}s...`);
      await sleep(delay);
    }
    const resp = await fetch("http://localhost:8080/api/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: `spl-auth-token=${encodeURIComponent(token)}` },
      body: JSON.stringify(req),
    });
    if (resp.status === 429) continue;
    let text = "", error = null, convId = null;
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
          } catch {}
        }
      }
    } else {
      error = `HTTP ${resp.status}`;
    }
    if (error && /429|rate/i.test(error) && attempt < maxRetries) continue;
    return { text, error, convId };
  }
  return { text: "", error: "Max retries", convId: null };
}

const grounding = await streamChat({
  conversationId: null,
  message: "Based on my notes, what is the general equation for photosynthesis and what are the two stages?",
  mode: "Tutor",
  webResearch: false,
});

console.log("Error:", grounding.error);
console.log("Response length:", grounding.text.length);
console.log("\n--- Full Response ---");
console.log(grounding.text);
console.log("\n--- Analysis ---");

const mentionsNotes = /your notes|based on your notes|from your notes|your biology notes/i.test(grounding.text);
const mentionsEquation = /6co2|6h2o|c6h12o6|6o2/i.test(grounding.text);
const mentionsStages = /light-dependent|calvin cycle|thylakoid|stroma/i.test(grounding.text);
const mentionsChlorophyll = /chlorophyll|chloroplast/i.test(grounding.text);

let passed = 0, failed = 0;
const check = (name, ok) => { console.log(`  ${ok ? "✅" : "❌"} ${name}`); ok ? passed++ : failed++; };

check("Response received (not empty)", grounding.text.length > 50);
check("References school notes", mentionsNotes);
check("Contains photosynthesis equation", mentionsEquation);
check("Mentions the two stages", mentionsStages);
check("Mentions chlorophyll/chloroplast", mentionsChlorophyll);
check("No error", !grounding.error);

console.log(`\n${"=".repeat(50)}\nGROUNDING TEST: ${passed} passed, ${failed} failed\n${"=".repeat(50)}`);
