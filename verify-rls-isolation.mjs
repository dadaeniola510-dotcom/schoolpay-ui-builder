// Behavioral RLS isolation check — run AFTER the policy fix is applied.
// Signs in as a principal (anon key + session token, exactly like the browser)
// and confirms they see ONLY their own school's rows on every core table.
//
// Usage: bun verify-rls-isolation.mjs
//   env: SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
//        PRINCIPAL1_EMAIL / PRINCIPAL1_PW  (default: dadaeniola921@gmail.com / Test1234!)
//        PRINCIPAL2_EMAIL / PRINCIPAL2_PW  (optional: a principal from a DIFFERENT school)
import { createClient } from "@supabase/supabase-js";
const apiUrl = "https://qnixnrlqzpwyffkdxifs.supabase.co";
const anonKey = process.env.SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const admin = createClient(apiUrl, serviceKey, { auth: { persistSession: false } });

const TABLES = ["pupils","classes","invoices","payments","homework","subjects","houses"];

// True per-school counts (service role, bypasses RLS)
const counts = {};
for (const t of TABLES) {
  const { data } = await admin.from(t).select("school_id");
  counts[t] = {};
  for (const r of (data || [])) counts[t][r.school_id] = (counts[t][r.school_id] || 0) + 1;
}
const { data: rolesAll } = await admin.from("user_roles").select("user_id,role,school_id");
const { data: profiles } = await admin.from("profiles").select("id,email,full_name");
const emailOf = (uid) => profiles?.find(p => p.id === uid)?.email ?? uid;

async function checkPrincipal(email, pw) {
  const uc = createClient(apiUrl, anonKey, { auth: { persistSession: false } });
  const { data: si, error: se } = await uc.auth.signInWithPassword({ email, password: pw });
  if (se) { console.log(`\n[${email}] sign-in FAILED: ${se.message}`); return; }
  const uid = si.user.id;
  const myRoles = (rolesAll || []).filter(r => r.user_id === uid);
  const sid = myRoles[0]?.school_id;
  console.log(`\n[${email}] uid=${uid} school=${sid} roles=${myRoles.map(r=>r.role).join(",")}`);
  let allIsolated = true;
  for (const t of TABLES) {
    const { data, error } = await uc.from(t).select("school_id");
    const visible = data || [];
    const visibleSchools = [...new Set(visible.map(r => r.school_id))];
    const ownCount = counts[t]?.[sid] ?? 0;
    const ok = visible.length === ownCount && visibleSchools.every(s => s === sid);
    if (!ok) allIsolated = false;
    console.log(`  ${t}: RLS=${visible.length} | true-in-school=${ownCount} | schools-seen=${JSON.stringify(visibleSchools)} ${ok ? "✅" : "❌ LEAK/MISSING"}`);
  }
  console.log(allIsolated ? "  ISOLATED ✅" : "  NOT ISOLATED ❌");
}

const p1e = process.env.PRINCIPAL1_EMAIL || "dadaeniola921@gmail.com";
const p1p = process.env.PRINCIPAL1_PW || "Test1234!";
await checkPrincipal(p1e, p1p);

if (process.env.PRINCIPAL2_EMAIL && process.env.PRINCIPAL2_PW) {
  await checkPrincipal(process.env.PRINCIPAL2_EMAIL, process.env.PRINCIPAL2_PW);
} else {
  console.log("\n(Second-principal cross-school check skipped — set PRINCIPAL2_EMAIL/PW to run it.)");
  // Show which other principals exist (by school) so the user can pick one
  const principals = (rolesAll || []).filter(r => r.role === "principal");
  console.log("Other principals available to test (need their password):");
  for (const p of principals) console.log(`  ${emailOf(p.user_id)} school=${p.school_id}`);
}
process.exit(0);
