import { createClient } from "@supabase/supabase-js";
const url = "https://qnixnrlqzpwyffkdxifs.supabase.co";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const anonKey = process.env.SUPABASE_ANON_KEY;
const svc = createClient(url, serviceKey, { auth: { persistSession: false } });

// Get all conversations with their messages
const { data: convs } = await svc.from("ai_conversations")
  .select("id, title, user_id, created_at").order("created_at", { ascending: true });

for (const c of (convs ?? [])) {
  const { data: msgs } = await svc.from("ai_messages")
    .select("role, content, sources").eq("conversation_id", c.id).order("created_at", { ascending: true });
  const aiMsgs = (msgs ?? []).filter(m => m.role === "assistant");
  const userMsgs = (msgs ?? []).filter(m => m.role === "user");
  if (aiMsgs.length > 0) {
    const longestAI = aiMsgs.reduce((a, b) => a.content.length > b.content.length ? a : b);
    console.log(`\n📝 "${c.title}" | ${msgs?.length} msgs | ${userMsgs.length}u/${aiMsgs.length}a`);
    console.log(`   User: ${(userMsgs[0]?.content ?? "").slice(0, 100)}`);
    console.log(`   AI (${longestAI.content.length} chars): ${longestAI.content.slice(0, 200)}`);
    if (longestAI.sources?.length) {
      console.log(`   Sources: ${longestAI.sources.length} — ${longestAI.sources.map(s => s.uri).join(", ")}`);
    }
  } else {
    console.log(`\n📝 "${c.title}" | ${msgs?.length} msgs (NO AI response)`);
  }
}
