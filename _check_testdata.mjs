import { createClient } from "@supabase/supabase-js";
const url = "https://qnixnrlqzpwyffkdxifs.supabase.co";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const sb = createClient(url, serviceKey, { auth: { persistSession: false } });

// Check test students
const { data: users } = await sb.auth.admin.listUsers();
const testUsers = users.users.filter(u => u.email?.includes("ai-student-test") || u.email?.includes("b44test.edu"));
console.log("Test users found:", testUsers.length);
for (const u of testUsers) {
  console.log(`  ${u.email} (${u.id}) created: ${u.created_at}`);
}

// Check test conversations
const { data: convs } = await sb.from("ai_conversations").select("id, user_id, title, created_at").order("created_at", { ascending: false }).limit(20);
console.log("\nAI conversations:", convs?.length ?? 0);
for (const c of (convs ?? [])) {
  const { count } = await sb.from("ai_messages").select("id", { count: "exact", head: true }).eq("conversation_id", c.id);
  console.log(`  ${c.title.slice(0,50)} | user=${c.user_id?.slice(0,8)} | msgs=${count} | ${c.created_at}`);
}

// Check test notes
const { data: notes } = await sb.from("notes").select("id, title, school_id, class_id").ilike("title", "%photosynthesis%").limit(10);
console.log("\nPhotosynthesis notes:", notes?.length ?? 0);
for (const n of (notes ?? [])) {
  console.log(`  ${n.title} | school=${n.school_id?.slice(0,8)} | class=${n.class_id?.slice(0,8)}`);
}

// Check test school
const { data: school } = await sb.from("schools").select("id, name").eq("id", "02e4c3d2-b809-4505-81ea-fcd3fd6c17c8").maybeSingle();
console.log("\nTest school:", school?.name ?? "not found");
