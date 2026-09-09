import { createClient } from "@supabase/supabase-js";
const url = "https://qnixnrlqzpwyffkdxifs.supabase.co";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const svc = createClient(url, serviceKey, { auth: { persistSession: false } });

// Check if the test student exists
const { data: user, error } = await svc.auth.admin.getUserById("60635338-710e-4b8e-9b5c-62c98c7ef40d");
if (error) {
  console.log("❌ Test student not found:", error.message);
} else {
  console.log("✅ Test student exists:", user.user?.email);
}

// Try to sign in
const anonKey = process.env.SUPABASE_ANON_KEY;
const sb = createClient(url, anonKey, { auth: { persistSession: false } });
const { data: signIn, error: signInErr } = await sb.auth.signInWithPassword({
  email: "ai-student-test-1788967260888@b44test.edu",
  password: "Test1234!",
});
if (signInErr) {
  console.log("❌ Login failed:", signInErr.message);
} else {
  console.log("✅ Login successful:", signIn.user?.id);
}
