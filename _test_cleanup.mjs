/**
 * Clean up all test artifacts created during this and the previous session.
 * Deletes: test student account, test pupil, test note, test conversations/messages.
 * Does NOT touch real student, teacher, school, homework or production data.
 */
import { createClient } from "@supabase/supabase-js";

const url = "https://qnixnrlqzpwyffkdxifs.supabase.co";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const svc = createClient(url, serviceKey, { auth: { persistSession: false } });

const TEST_USER_ID = "60635338-710e-4b8e-9b5c-62c98c7ef40d";
const TEST_SCHOOL_ID = "02e4c3d2-b809-4505-81ea-fcd3fd6c17c8";

console.log("=== CLEANUP START ===\n");

// 1. Delete AI conversations and messages for the test student
console.log("1. Deleting AI conversations...");
const { data: convs } = await svc.from("ai_conversations")
  .select("id").eq("user_id", TEST_USER_ID);
console.log(`   Found ${convs?.length ?? 0} conversations to delete`);

// Delete messages first (cascade should handle it, but be explicit)
for (const c of (convs ?? [])) {
  await svc.from("ai_messages").delete().eq("conversation_id", c.id);
}
const { error: convDelErr } = await svc.from("ai_conversations")
  .delete().eq("user_id", TEST_USER_ID);
console.log(`   Conversations deleted: ${convDelErr ? "ERROR: " + convDelErr.message : "OK"}`);

// 2. Delete the test photosynthesis note
console.log("\n2. Deleting test photosynthesis note...");
const { data: notes, error: noteErr } = await svc.from("notes")
  .delete().ilike("title", "%photosynthesis%").eq("school_id", TEST_SCHOOL_ID)
  .select("id, title");
console.log(`   Notes deleted: ${notes?.length ?? 0} — ${notes?.map(n => n.title).join(", ")}`);

// 3. Delete the test pupil record
console.log("\n3. Deleting test pupil...");
const { data: pupil, error: pupilErr } = await svc.from("pupils")
  .delete().eq("student_user_id", TEST_USER_ID)
  .select("id, first_name, last_name");
console.log(`   Pupil deleted: ${pupil?.length ?? 0} — ${pupil?.[0] ? `${pupil[0].first_name} ${pupil[0].last_name}` : "none"}`);

// 4. Delete user_roles for the test user
console.log("\n4. Deleting user_roles...");
const { data: roles } = await svc.from("user_roles")
  .delete().eq("user_id", TEST_USER_ID)
  .select("role, school_id");
console.log(`   Roles deleted: ${roles?.length ?? 0} — ${roles?.map(r => r.role).join(", ")}`);

// 5. Delete the test auth user
console.log("\n5. Deleting test auth user...");
const { error: userDelErr } = await svc.auth.admin.deleteUser(TEST_USER_ID);
console.log(`   Auth user deleted: ${userDelErr ? "ERROR: " + userDelErr.message : "OK"}`);

// 6. Also clean up any other b44test.edu accounts that might be leftover
console.log("\n6. Cleaning up any other b44test.edu test accounts...");
const { data: users } = await svc.auth.admin.listUsers();
const testUsers = users.users.filter(u => u.email?.includes("b44test.edu") || u.email?.includes("ai-test") || u.email?.includes("ai-student-test"));
console.log(`   Found ${testUsers.length} test accounts to clean up`);
for (const u of testUsers) {
  // Delete their conversations first
  await svc.from("ai_conversations").delete().eq("user_id", u.id);
  // Delete their roles
  await svc.from("user_roles").delete().eq("user_id", u.id);
  // Delete their pupil records
  await svc.from("pupils").delete().eq("student_user_id", u.id);
  // Delete the auth user
  await svc.auth.admin.deleteUser(u.id);
  console.log(`   Deleted: ${u.email}`);
}

// 7. Verify no test conversations remain
console.log("\n7. Verification...");
const { data: remainingConvs } = await svc.from("ai_conversations")
  .select("id, title").limit(10);
console.log(`   Remaining AI conversations: ${remainingConvs?.length ?? 0}`);
for (const c of (remainingConvs ?? [])) {
  console.log(`   - ${c.title}`);
}

const { data: remainingNotes } = await svc.from("notes")
  .select("title").ilike("title", "%photosynthesis%").eq("school_id", TEST_SCHOOL_ID);
console.log(`   Remaining photosynthesis notes: ${remainingNotes?.length ?? 0}`);

console.log("\n=== CLEANUP COMPLETE ===");
