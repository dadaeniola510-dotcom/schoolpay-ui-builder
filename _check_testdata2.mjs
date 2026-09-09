import { createClient } from "@supabase/supabase-js";
const url = "https://qnixnrlqzpwyffkdxifs.supabase.co";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const sb = createClient(url, serviceKey, { auth: { persistSession: false } });

// Find test student by user_id from conversations
const { data: convs } = await sb.from("ai_conversations").select("user_id").limit(5);
const userIds = [...new Set(convs?.map(c => c.user_id) ?? [])];
console.log("User IDs with conversations:", userIds);

for (const uid of userIds) {
  const { data: u } = await sb.auth.admin.getUserById(uid);
  console.log(`User ${uid}: email=${u?.user?.email}`);
  
  // Check roles
  const { data: roles } = await sb.from("user_roles").select("role, school_id").eq("user_id", uid);
  console.log(`  Roles:`, roles);
  
  // Check pupil
  const { data: pupil } = await sb.from("pupils").select("id, first_name, last_name, class_id, student_user_id").eq("student_user_id", uid).maybeSingle();
  console.log(`  Pupil:`, pupil);
}

// Check the research conversation messages - see if there's an error
const { data: researchConv } = await sb.from("ai_conversations").select("id").ilike("title", "%Research the causes%").maybeSingle();
if (researchConv) {
  const { data: msgs } = await sb.from("ai_messages").select("role, content").eq("conversation_id", researchConv.id).order("created_at", { ascending: true });
  console.log("\nResearch conversation messages:", msgs?.length);
  for (const m of (msgs ?? [])) {
    console.log(`  [${m.role}] ${m.content.slice(0, 200)}`);
  }
}
