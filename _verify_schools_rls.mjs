import { createClient } from "@supabase/supabase-js";
const url = "https://qnixnrlqzpwyffkdxifs.supabase.co";
const anonKey = process.env.SUPABASE_ANON_KEY;

// Sign in as test student
const sb = createClient(url, anonKey, { auth: { persistSession: false } });
const { data: signIn } = await sb.auth.signInWithPassword({
  email: "ai-student-test-1788967260888@b44test.edu",
  password: "Test1234!",
});
const token = signIn.session.access_token;

const sbAuthed = createClient(url, anonKey, {
  auth: { persistSession: false },
  global: { headers: { Authorization: `Bearer ${token}` } },
});

// Student should only see their own school
const { data: schools, error } = await sbAuthed.from("schools").select("id, name");
console.log("Schools visible to student:", schools?.length, "error:", error?.message ?? "none");
for (const s of (schools ?? [])) {
  console.log(`  ${s.name} (${s.id.slice(0,8)})`);
}

// Anon (no auth) should see NO schools now
const sbAnon = createClient(url, anonKey, { auth: { persistSession: false } });
const { data: anonSchools, error: anonErr } = await sbAnon.from("schools").select("id, name");
console.log("\nSchools visible to anon:", anonSchools?.length, "error:", anonErr?.message ?? "none");

// Super admin should still see all schools
const { data: adminSignIn } = await sb.auth.signInWithPassword({
  email: "avenixlabsadmin@gmail.com",
  password: "Test1234!",
});
if (adminSignIn.session) {
  const sbAdmin = createClient(url, anonKey, {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${adminSignIn.session.access_token}` } },
  });
  const { data: adminSchools } = await sbAdmin.from("schools").select("id, name");
  console.log("\nSchools visible to super admin:", adminSchools?.length);
}
