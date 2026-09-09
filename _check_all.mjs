import { createClient } from "@supabase/supabase-js";
const url = "https://qnixnrlqzpwyffkdxifs.supabase.co";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const svc = createClient(url, serviceKey, { auth: { persistSession: false } });

const { data: convs } = await svc.from("ai_conversations")
  .select("id, title, created_at").order("created_at", { ascending: true });

console.log(`Total conversations: ${convs?.length}\n`);
for (const c of (convs ?? [])) {
  const { count } = await svc.from("ai_messages")
    .select("id", { count: "exact", head: true }).eq("conversation_id", c.id);
  const hasAI = count > 1;
  console.log(`  ${hasAI ? "✅" : "❌"} ${c.created_at?.slice(11,19)} | ${count} msgs | "${c.title.slice(0,60)}"`);
}
