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
const sbAAuthed = createClient(url, anonKey, {
  auth: { persistSession: false },
  global: { headers: { Authorization: `Bearer ${tokenA}` } },
});

// Check what tables the student can access
console.log("=== Tables Student A Can Access ===");

// schools
const { data: schools, error: sErr } = await sbAAuthed.from("schools").select("id, name").limit(5);
console.log(`schools: ${schools?.length ?? 0} rows, error: ${sErr?.message ?? "none"}`);
if (schools?.length) console.log("  First:", schools[0]?.name);

// user_roles
const { data: roles, error: rErr } = await sbAAuthed.from("user_roles").select("user_id, role, school_id").limit(5);
console.log(`user_roles: ${roles?.length ?? 0} rows, error: ${rErr?.message ?? "none"}`);
if (roles?.length) console.log("  Sample:", roles[0]?.role, roles[0]?.school_id);

// pupils
const { data: pupils, error: pErr } = await sbAAuthed.from("pupils").select("id, first_name, last_name").limit(5);
console.log(`pupils: ${pupils?.length ?? 0} rows, error: ${pErr?.message ?? "none"}`);

// notes
const { data: notes, error: nErr } = await sbAAuthed.from("notes").select("id, title").limit(5);
console.log(`notes: ${notes?.length ?? 0} rows, error: ${nErr?.message ?? "none"}`);

// homework
const { data: hw, error: hwErr } = await sbAAuthed.from("homework").select("id, title").limit(5);
console.log(`homework: ${hw?.length ?? 0} rows, error: ${hwErr?.message ?? "none"}`);

// invoices
const { data: inv, error: iErr } = await sbAAuthed.from("invoices").select("id").limit(5);
console.log(`invoices: ${inv?.length ?? 0} rows, error: ${iErr?.message ?? "none"}`);

// payments
const { data: pay, error: payErr } = await sbAAuthed.from("payments").select("id").limit(5);
console.log(`payments: ${pay?.length ?? 0} rows, error: ${payErr?.message ?? "none"}`);

// Check what the student dashboard actually queries (check the route file)
console.log("\n=== Student Route Files ===");
// The student dashboard routes
