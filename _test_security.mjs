/**
 * Security verification — RLS isolation, key exposure, cross-user access.
 * Tests that Student A cannot read/modify Student B's conversations, and that
 * the GEMINI_API_KEY is never exposed to the client.
 */
import { createClient } from "@supabase/supabase-js";

const url = "https://qnixnrlqzpwyffkdxifs.supabase.co";
const anonKey = process.env.SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const svc = createClient(url, serviceKey, { auth: { persistSession: false } });

let passed = 0, failed = 0;
function check(name, ok, extra = "") {
  if (ok) { console.log(`  ✅ ${name} PASS${extra}`); passed++; }
  else { console.log(`  ❌ ${name} FAIL${extra}`); failed++; }
}

// ===================================================================
// 1. Verify GEMINI_API_KEY is never exposed to the client
// ===================================================================
console.log("\n=== 1. API Key Security ===");

// Check vite.config.ts for define statements
const viteConfig = await Bun.file("vite.config.ts").text();
const definesGemini = /GEMINI_API_KEY|GEMINI_MODEL/i.test(viteConfig);
check("Vite config does NOT define GEMINI_API_KEY for client", !definesGemini);

// Check the client-side chat file for any key reference
const clientChat = await Bun.file("src/lib/ai-chat-client.ts").text();
const clientHasKey = /GEMINI_API_KEY|x-goog-api-key|generativelanguage/i.test(clientChat);
check("Client chat module has NO Gemini key/API references", !clientHasKey);

// Check the client bundle doesn't include the key
// The key is only in ai-assistant.server.ts
const serverFile = await Bun.file("src/lib/ai-assistant.server.ts").text();
const serverHasKey = /GEMINI_API_KEY/.test(serverFile);
check("Server module reads GEMINI_API_KEY from env", serverHasKey);

// Check the API endpoint never returns the key
// The handleAiChat function returns SSE with text deltas, conversation IDs, and sources
// No key is ever sent in the response
const endpointCode = serverFile.slice(serverFile.indexOf("export async function handleAiChat"));
const endpointReturnsKey = /GEMINI_API_KEY|API_KEY/.test(endpointCode);
check("API endpoint never references the key in its response", !endpointReturnsKey);

// Check server.ts routing
const serverTs = await Bun.file("src/server.ts").text();
const serverTsHasApiKey = /GEMINI_API_KEY/.test(serverTs);
check("server.ts does not expose GEMINI_API_KEY", !serverTsHasApiKey);

// ===================================================================
// 2. Create a second test student to verify isolation
// ===================================================================
console.log("\n=== 2. Creating Second Test Student (Student B) ===");

const schoolId = "02e4c3d2-b809-4505-81ea-fcd3fd6c17c8";
const emailB = `ai-student-b-${Date.now()}@b44test.edu`;
const passwordB = "Test1234!";

const { data: authB, error: authBErr } = await svc.auth.admin.createUser({
  email: emailB,
  password: passwordB,
  email_confirm: true,
});
if (authBErr) { console.log("  ❌ Failed to create Student B:", authBErr.message); process.exit(1); }
const userIdB = authB.user.id;
console.log(`  Student B: ${emailB} (${userIdB})`);

// Create role
await svc.from("user_roles").insert({ user_id: userIdB, role: "student", school_id: schoolId });

// Create pupil
const { data: classes } = await svc.from("classes").select("id, name").eq("school_id", schoolId).limit(1);
const classId = classes?.[0]?.id;
await svc.from("pupils").insert({
  school_id: schoolId,
  class_id: classId,
  first_name: "Student",
  last_name: "B",
  admission_no: `B-${Date.now().toString().slice(-6)}`,
  student_user_id: userIdB,
});

// Create a conversation for Student B
const { data: convB } = await svc.from("ai_conversations")
  .insert({ user_id: userIdB, school_id: schoolId, title: "Student B private conversation" })
  .select("id").single();
console.log(`  Student B conversation: ${convB.id}`);

await svc.from("ai_messages").insert({
  conversation_id: convB.id,
  role: "user",
  content: "This is Student B's secret message.",
});
await svc.from("ai_messages").insert({
  conversation_id: convB.id,
  role: "assistant",
  content: "This is Student B's secret AI response.",
});

// ===================================================================
// 3. Student A tries to read Student B's conversations (should fail)
// ===================================================================
console.log("\n=== 3. Cross-User Isolation ===");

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

// Student A tries to list ALL conversations (should only see their own)
const { data: allConvs, error: listErr } = await sbAAuthed
  .from("ai_conversations")
  .select("id, title, user_id");
const seesB = (allConvs ?? []).some(c => c.user_id === userIdB);
check("Student A cannot see Student B's conversations", !seesB, ` (saw ${allConvs?.length} conversations, none belonging to B)`);

// Student A tries to read Student B's conversation messages directly
const { data: bMsgs, error: bMsgErr } = await sbAAuthed
  .from("ai_messages")
  .select("content")
  .eq("conversation_id", convB.id);
check("Student A cannot read Student B's messages", !bMsgs || bMsgs.length === 0, ` (got ${bMsgs?.length ?? 0} messages)`);

// Student A tries to rename Student B's conversation
const { error: renameErr } = await sbAAuthed
  .from("ai_conversations")
  .update({ title: "HACKED by A" })
  .eq("id", convB.id);
const bConvAfterRename = await svc.from("ai_conversations").select("title").eq("id", convB.id).maybeSingle();
check("Student A cannot rename Student B's conversation", bConvAfterRename?.title === "Student B private conversation", ` (title is: "${bConvAfterRename?.title}")`);

// Student A tries to delete Student B's conversation
const { error: deleteErr } = await sbAAuthed
  .from("ai_conversations")
  .delete()
  .eq("id", convB.id);
const bConvAfterDelete = await svc.from("ai_conversations").select("id").eq("id", convB.id).maybeSingle();
check("Student A cannot delete Student B's conversation", !!bConvAfterDelete, ` (still exists: ${!!bConvAfterDelete})`);

// Student A tries to insert messages into Student B's conversation
const { error: insertErr } = await sbAAuthed
  .from("ai_messages")
  .insert({ conversation_id: convB.id, role: "user", content: "injected by A" });
const injected = await svc.from("ai_messages").select("content").eq("conversation_id", convB.id);
const hasInjection = (injected.data ?? []).some(m => m.content === "injected by A");
check("Student A cannot inject messages into Student B's conversation", !hasInjection, ` (injection ${hasInjection ? "succeeded" : "blocked"})`);

// ===================================================================
// 4. Student cannot access teacher/admin data
// ===================================================================
console.log("\n=== 4. Student Cannot Access Admin/Teacher Data ===");

// Student A tries to read pupils (school-scoped, should be blocked for students)
const { data: pupils, error: pupilErr } = await sbAAuthed
  .from("pupils")
  .select("id, first_name, last_name")
  .limit(10);
check("Student cannot list all pupils", !pupils || pupils.length === 0, ` (got ${pupils?.length ?? 0} pupils)`);

// Student A tries to read invoices
const { data: invoices, error: invErr } = await sbAAuthed
  .from("invoices")
  .select("id")
  .limit(10);
check("Student cannot list invoices", !invoices || invoices.length === 0, ` (got ${invoices?.length ?? 0} invoices)`);

// Student A tries to read payments
const { data: payments, error: payErr } = await sbAAuthed
  .from("payments")
  .select("id")
  .limit(10);
check("Student cannot list payments", !payments || payments.length === 0, ` (got ${payments?.length ?? 0} payments)`);

// Student A tries to read schools (admin data)
const { data: schools, error: schoolErr } = await sbAAuthed
  .from("schools")
  .select("id, name")
  .limit(10);
check("Student cannot list schools", !schools || schools.length === 0, ` (got ${schools?.length ?? 0} schools)`);

// Student A tries to read user_roles (should not see other users' roles)
const { data: roles, error: roleErr } = await sbAAuthed
  .from("user_roles")
  .select("user_id, role, school_id")
  .limit(10);
check("Student cannot list user_roles", !roles || roles.length === 0, ` (got ${roles?.length ?? 0} roles)`);

// ===================================================================
// 5. Verify RLS policies don't have USING true
// ===================================================================
console.log("\n=== 5. RLS Policy Check ===");

// Read the migration file
const migration = await Bun.file("supabase/migrations/0008_ai_assistant.sql").text();
const hasUsingTrue = /USING\s*\(\s*true\s*\)/i.test(migration);
const hasWithCheckTrue = /WITH CHECK\s*\(\s*true\s*\)/i.test(migration);
check("AI migration has NO USING true", !hasUsingTrue);
check("AI migration has NO WITH CHECK true", !hasWithCheckTrue);

// Check the conversation policy uses auth.uid()
const convPolicyUsesUid = /ai_conversations_owner[\s\S]*USING\s*\(user_id\s*=\s*auth\.uid\(\)/i.test(migration);
check("Conversation policy uses user_id = auth.uid()", convPolicyUsesUid);

// Check message policy checks conversation ownership
const msgPolicyChecksOwner = /ai_messages_read_owner[\s\S]*EXISTS[\s\S]*ai_conversations[\s\S]*user_id\s*=\s*auth\.uid\(\)/i.test(migration);
check("Message policy checks conversation ownership", msgPolicyChecksOwner);

// ===================================================================
// 6. Verify the API endpoint requires authentication
// ===================================================================
console.log("\n=== 6. API Authentication ===");

// Without auth cookie
const noAuthResp = await fetch("http://localhost:8080/api/ai/chat", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ message: "test" }),
});
check("API rejects unauthenticated request", noAuthResp.status === 401, ` (status: ${noAuthResp.status})`);

// With a fake/invalid token
const fakeAuthResp = await fetch("http://localhost:8080/api/ai/chat", {
  method: "POST",
  headers: { "Content-Type": "application/json", Cookie: "spl-auth-token=invalid-token" },
  body: JSON.stringify({ message: "test" }),
});
check("API rejects invalid token", fakeAuthResp.status === 401, ` (status: ${fakeAuthResp.status})`);

// Teacher trying to use the AI endpoint (should fail - only students)
// Sign in as a teacher
const teacherEmail = "micandretutors@gmail.com";
const sbTeacher = createClient(url, anonKey, { auth: { persistSession: false } });
const { data: teacherSignIn } = await sbTeacher.auth.signInWithPassword({
  email: teacherEmail,
  password: "Test1234!",
}).catch(() => ({ data: null, error: { message: "sign-in failed" } }));

if (teacherSignIn?.session) {
  const teacherResp = await fetch("http://localhost:8080/api/ai/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: `spl-auth-token=${encodeURIComponent(teacherSignIn.session.access_token)}` },
    body: JSON.stringify({ message: "test" }),
  });
  check("Teacher cannot use student AI endpoint", teacherResp.status === 401, ` (status: ${teacherResp.status})`);
} else {
  console.log("  ⚠️  Could not sign in as teacher to test (skipped)");
}

// ===================================================================
// 7. Cleanup Student B
// ===================================================================
console.log("\n=== 7. Cleanup Student B ===");
await svc.from("ai_conversations").delete().eq("user_id", userIdB);
await svc.from("pupils").delete().eq("student_user_id", userIdB);
await svc.from("user_roles").delete().eq("user_id", userIdB);
await svc.auth.admin.deleteUser(userIdB);
console.log("  ✅ Student B deleted");

// ===================================================================
// Summary
// ===================================================================
console.log(`\n${"=".repeat(50)}`);
console.log(`SECURITY TESTS: ${passed} passed, ${failed} failed`);
console.log(`${"=".repeat(50)}`);
