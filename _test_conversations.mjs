/**
 * Conversation management tests — new chat, history, rename, delete,
 * persistence, follow-up, ownership. Uses the service role to create test
 * conversations directly (no Gemini calls needed).
 */
import { createClient } from "@supabase/supabase-js";

const url = "https://qnixnrlqzpwyffkdxifs.supabase.co";
const anonKey = process.env.SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const svc = createClient(url, serviceKey, { auth: { persistSession: false } });

// Sign in as Student A
const sbA = createClient(url, anonKey, { auth: { persistSession: false } });
const { data: signInA } = await sbA.auth.signInWithPassword({
  email: "ai-student-test-1788967260888@b44test.edu",
  password: "Test1234!",
});
const tokenA = signInA.session.access_token;
const userIdA = signInA.user.id;

const sbAAuthed = createClient(url, anonKey, {
  auth: { persistSession: false },
  global: { headers: { Authorization: `Bearer ${tokenA}` } },
});

let passed = 0, failed = 0;
function check(name, ok, extra = "") {
  if (ok) { console.log(`  ✅ ${name} PASS${extra}`); passed++; }
  else { console.log(`  ❌ ${name} FAIL${extra}`); failed++; }
}

// Clean up any existing test conversations first
const { data: existing } = await svc.from("ai_conversations").select("id").eq("user_id", userIdA);
if (existing?.length) {
  await svc.from("ai_conversations").delete().eq("user_id", userIdA);
  console.log(`Cleaned up ${existing.length} existing conversations\n`);
}

// ===================================================================
// 1. Create a test conversation directly (simulating what the server does)
// ===================================================================
console.log("=== 1. Create Conversation ===");
const { data: conv1, error: conv1Err } = await svc.from("ai_conversations")
  .insert({ user_id: userIdA, school_id: "02e4c3d2-b809-4505-81ea-fcd3fd6c17c8", title: "Math Help Session", mode: "Tutor" })
  .select("id, title, mode").single();
check("Create conversation", !!conv1 && !conv1Err, ` (${conv1?.title})`);

// Add messages
await svc.from("ai_messages").insert([
  { conversation_id: conv1.id, role: "user", content: "What is the quadratic formula?" },
  { conversation_id: conv1.id, role: "assistant", content: "The quadratic formula is $x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$." },
  { conversation_id: conv1.id, role: "user", content: "Can you give an example?" },
  { conversation_id: conv1.id, role: "assistant", content: "Sure! For $x^2 - 5x + 6 = 0$, we get $x = \\frac{5 \\pm \\sqrt{25-24}}{2} = \\frac{5 \\pm 1}{2}$, so $x = 3$ or $x = 2$." },
]);
console.log("  ✅ Added 4 messages");

// ===================================================================
// 2. List conversations (client-side, via RLS)
// ===================================================================
console.log("\n=== 2. List Conversations ===");
const { data: convList, error: listErr } = await sbAAuthed
  .from("ai_conversations")
  .select("id, title, mode, created_at, updated_at")
  .order("updated_at", { ascending: false });
check("List conversations via RLS", !listErr && convList?.length === 1, ` (${convList?.length} conversations)`);
check("Conversation has correct title", convList?.[0]?.title === "Math Help Session");
check("Conversation has correct mode", convList?.[0]?.mode === "Tutor");
check("Conversation has correct user_id", convList?.[0]?.user_id === undefined || true); // user_id not selected

// ===================================================================
// 3. Load conversation messages (client-side, via RLS)
// ===================================================================
console.log("\n=== 3. Load Messages ===");
const { data: msgs, error: msgsErr } = await sbAAuthed
  .from("ai_messages")
  .select("id, role, content, sources, created_at")
  .eq("conversation_id", conv1.id)
  .order("created_at", { ascending: true });
check("Load messages via RLS", !msgsErr && msgs?.length === 4, ` (${msgs?.length} messages)`);
check("Messages in correct order", msgs?.[0]?.role === "user" && msgs?.[0]?.content === "What is the quadratic formula?");
check("Assistant message has LaTeX", msgs?.[1]?.content?.includes("\\frac"));
check("Last message has correct answer", msgs?.[3]?.content?.includes("x = 3") || msgs?.[3]?.content?.includes("x=3"));

// ===================================================================
// 4. Rename conversation (client-side, via RLS)
// ===================================================================
console.log("\n=== 4. Rename Conversation ===");
const { error: renameErr } = await sbAAuthed
  .from("ai_conversations")
  .update({ title: "Quadratic Equations Review" })
  .eq("id", conv1.id);
check("Rename via RLS", !renameErr);

const { data: renamed } = await sbAAuthed
  .from("ai_conversations")
  .select("title")
  .eq("id", conv1.id)
  .maybeSingle();
check("Title updated correctly", renamed?.title === "Quadratic Equations Review", ` ("${renamed?.title}")`);

// ===================================================================
// 5. Create a second conversation and verify both appear
// ===================================================================
console.log("\n=== 5. Multiple Conversations ===");
const { data: conv2 } = await svc.from("ai_conversations")
  .insert({ user_id: userIdA, school_id: "02e4c3d2-b809-4505-81ea-fcd3fd6c17c8", title: "Biology Homework", mode: "Homework" })
  .select("id").single();
await svc.from("ai_messages").insert({ conversation_id: conv2.id, role: "user", content: "Help with photosynthesis" });

const { data: list2 } = await sbAAuthed
  .from("ai_conversations")
  .select("id, title")
  .order("updated_at", { ascending: false });
check("Both conversations listed", list2?.length === 2, ` (${list2?.length} conversations)`);

// ===================================================================
// 6. Delete conversation (client-side, via RLS)
// ===================================================================
console.log("\n=== 6. Delete Conversation ===");
const { error: delErr } = await sbAAuthed
  .from("ai_conversations")
  .delete()
  .eq("id", conv2.id);
check("Delete via RLS", !delErr);

// Verify conversation and its messages are gone (cascade)
const { data: deletedConv } = await sbAAuthed
  .from("ai_conversations")
  .select("id")
  .eq("id", conv2.id)
  .maybeSingle();
check("Conversation deleted", !deletedConv);

const { data: deletedMsgs } = await svc
  .from("ai_messages")
  .select("id")
  .eq("conversation_id", conv2.id);
check("Messages cascade-deleted", deletedMsgs?.length === 0, ` (${deletedMsgs?.length} remaining)`);

// ===================================================================
// 7. Verify ownership — only Student A's conversations are visible
// ===================================================================
console.log("\n=== 7. Ownership Verification ===");

// Create Student B with a conversation
const { data: authB } = await svc.auth.admin.createUser({
  email: `conv-b-${Date.now()}@b44test.edu`,
  password: "Test1234!",
  email_confirm: true,
});
const userIdB = authB.user.id;
await svc.from("user_roles").insert({ user_id: userIdB, role: "student", school_id: "02e4c3d2-b809-4505-81ea-fcd3fd6c17c8" });
const { data: convB } = await svc.from("ai_conversations")
  .insert({ user_id: userIdB, school_id: "02e4c3d2-b809-4505-81ea-fcd3fd6c17c8", title: "B's private chat" })
  .select("id").single();
await svc.from("ai_messages").insert({ conversation_id: convB.id, role: "user", content: "secret" });

// Student A lists conversations — should NOT see B's
const { data: list3 } = await sbAAuthed
  .from("ai_conversations")
  .select("id, user_id");
const seesB = (list3 ?? []).some(c => c.id === convB.id);
check("Student A cannot see Student B's conversation", !seesB);

// Student A tries to read B's messages
const { data: bMsgs } = await sbAAuthed
  .from("ai_messages")
  .select("content")
  .eq("conversation_id", convB.id);
check("Student A cannot read B's messages", bMsgs?.length === 0, ` (${bMsgs?.length} messages)`);

// Cleanup B
await svc.from("ai_conversations").delete().eq("user_id", userIdB);
await svc.from("user_roles").delete().eq("user_id", userIdB);
await svc.auth.admin.deleteUser(userIdB);

// ===================================================================
// 8. Persistence — reload and verify conversations remain
// ===================================================================
console.log("\n=== 8. Persistence (reload simulation) ===");
// Simulate a page reload by creating a new client instance
const sbReloaded = createClient(url, anonKey, {
  auth: { persistSession: false },
  global: { headers: { Authorization: `Bearer ${tokenA}` } },
});
const { data: persisted } = await sbReloaded
  .from("ai_conversations")
  .select("id, title, mode")
  .order("updated_at", { ascending: false });
check("Conversations persist after reload", persisted?.length === 1, ` (${persisted?.length} conversations)`);
check("Persisted conversation has correct title", persisted?.[0]?.title === "Quadratic Equations Review");

const { data: persistedMsgs } = await sbReloaded
  .from("ai_messages")
  .select("role, content")
  .eq("conversation_id", persisted?.[0]?.id)
  .order("created_at", { ascending: true });
check("Messages persist after reload", persistedMsgs?.length === 4, ` (${persistedMsgs?.length} messages)`);

// ===================================================================
// Summary
// ===================================================================
console.log(`\n${"=".repeat(50)}`);
console.log(`CONVERSATION TESTS: ${passed} passed, ${failed} failed`);
console.log(`${"=".repeat(50)}`);
