/**
 * Debug the rename test and check schools/user_roles RLS
 */
import { createClient } from "@supabase/supabase-js";

const url = "https://qnixnrlqzpwyffkdxifs.supabase.co";
const anonKey = process.env.SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const svc = createClient(url, serviceKey, { auth: { persistSession: false } });

// 1. Check RLS status on schools and user_roles
console.log("=== RLS Status Check ===");

// Use a direct SQL query via the service client
const { data: tablesRls, error: rlsErr } = await svc
  .from("information_schema.tables")
  .select("table_name, is_row_security_enabled")
  .in("table_name", ["schools", "user_roles", "pupils", "notes", "homework", "ai_conversations", "ai_messages"])
  .eq("table_schema", "public");

console.log("RLS enabled status:");
for (const t of (tablesRls ?? [])) {
  console.log(`  ${t.table_name}: RLS=${t.is_row_security_enabled}`);
}

// 2. Debug the rename test - create a conversation and try to rename it as another user
console.log("\n=== Rename Debug ===");

const schoolId = "02e4c3d2-b809-4505-81ea-fcd3fd6c17c8";

// Create Student B
const { data: authB } = await svc.auth.admin.createUser({
  email: `debug-b-${Date.now()}@b44test.edu`,
  password: "Test1234!",
  email_confirm: true,
});
const userIdB = authB.user.id;
await svc.from("user_roles").insert({ user_id: userIdB, role: "student", school_id: schoolId });

// Create conversation for B
const { data: convB, error: convErr } = await svc.from("ai_conversations")
  .insert({ user_id: userIdB, school_id: schoolId, title: "Original Title" })
  .select("id, title").single();

console.log("Conversation created:", JSON.stringify(convB));
console.log("Conversation error:", convErr?.message);

// Sign in as Student A
const sbA = createClient(url, anonKey, { auth: { persistSession: false } });
const { data: signInA } = await sbA.auth.signInWithPassword({
  email: "ai-student-test-1788967260888@b44test.edu",
  password: "Test1234!",
});
const tokenA = signInA.session.access_token;

const sbAAuthed = createClient(url, anonKey, {
  auth: { persistSession: false },
  global: { headers: { Authorization: `Bearer ${tokenA}` } },
});

// Student A tries to rename B's conversation
const { data: updateResult, error: updateErr, count: updateCount } = await sbAAuthed
  .from("ai_conversations")
  .update({ title: "HACKED" })
  .eq("id", convB.id);

console.log("\nUpdate result:", JSON.stringify(updateResult));
console.log("Update error:", updateErr?.message);
console.log("Update count:", updateCount);

// Check what the service role sees
const { data: checkConv, error: checkErr } = await svc
  .from("ai_conversations")
  .select("id, title, user_id")
  .eq("id", convB.id)
  .maybeSingle();

console.log("\nService role query result:", JSON.stringify(checkConv));
console.log("Service role query error:", checkErr?.message);
console.log("Title:", checkConv?.title);

// Cleanup
await svc.from("ai_conversations").delete().eq("id", convB.id);
await svc.from("user_roles").delete().eq("user_id", userIdB);
await svc.auth.admin.deleteUser(userIdB);
console.log("\n✅ Cleaned up");

// 3. Check what policies exist on schools and user_roles
console.log("\n=== Checking policies on schools and user_roles ===");
const { data: policies } = await svc
  .from("pg_policies")
  .select("tablename, policyname, cmd, qual, with_check")
  .in("tablename", ["schools", "user_roles"])
  .eq("schemaname", "public");

for (const p of (policies ?? [])) {
  console.log(`  ${p.tablename}.${p.policyname} (${p.cmd}):`);
  console.log(`    USING: ${p.qual || "(none)"}`);
  console.log(`    WITH CHECK: ${p.with_check || "(none)"}`);
}
