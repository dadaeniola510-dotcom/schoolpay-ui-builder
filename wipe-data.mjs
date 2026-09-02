import { createClient } from "@supabase/supabase-js";

const apiUrl = "https://qnixnrlqzpwyffkdxifs.supabase.co";
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const sb = createClient(apiUrl, key, { auth: { persistSession: false } });

const KEEP_EMAIL = "avenixlabsadmin@gmail.com";
const KEEP_USER_ID = "b4f4a6d9-3788-41df-8c1a-ad6caead5565";

function log(label, result) {
  if (result.error) {
    console.log(`❌ ${label}: ERROR - ${result.error.message}`);
  } else {
    console.log(`✅ ${label}: ${result.count ?? 0} rows deleted`);
  }
}

console.log("=".repeat(70));
console.log("FULL DATA WIPE — STARTING");
console.log("=".repeat(70));

// Step 1: Child tables (dependent on schools)
console.log("\n--- Step 1: Child tables ---");

const tablesToWipe = [
  "pupils",
  "classes",
  "fee_structures",
  "fee_overrides",
  "pupil_fees",
  "payments",
  "invoices",
  "subscriptions",
  "past_questions",
  "shared_notes",
  "teacher_subjects",
  "audit_logs",
];

for (const table of tablesToWipe) {
  // Delete all rows (these are all school-scoped)
  const result = await sb.from(table).delete().neq("id", "00000000-0000-0000-0000-000000000000");
  // The neq is a no-op trick to allow delete without filter; use a different approach
  // Actually for Supabase, we need to use .neq with a column that always exists
  // Let's try a different approach - delete where school_id is not null OR is null
  const { data, error } = await sb.from(table).delete().gte("created_at", "1900-01-01").select("id");
  if (error) {
    // Try with school_id filter for tables that have it
    const { error: e2 } = await sb.from(table).delete().not("school_id", "is", null);
    if (e2) {
      console.log(`⚠️  ${table}: ${e2.message.slice(0, 100)}`);
    } else {
      console.log(`✅ ${table}: wiped (via school_id)`);
    }
  } else {
    console.log(`✅ ${table}: wiped (${data?.length ?? 0} rows)`);
  }
}

// Step 2: user_roles (keep only the super admin's role)
console.log("\n--- Step 2: user_roles ---");
const { data: rolesDeleted, error: rolesErr } = await sb
  .from("user_roles")
  .delete()
  .neq("user_id", KEEP_USER_ID)
  .select("id");
console.log(`✅ user_roles: ${rolesDeleted?.length ?? 0} rows deleted (kept super_admin)`);
if (rolesErr) console.log(`   Error: ${rolesErr.message}`);

// Step 3: profiles (keep only the super admin's profile)
console.log("\n--- Step 3: profiles ---");
const { data: profilesDeleted, error: profilesErr } = await sb
  .from("profiles")
  .delete()
  .neq("id", KEEP_USER_ID)
  .select("id");
console.log(`✅ profiles: ${profilesDeleted?.length ?? 0} rows deleted (kept super_admin)`);
if (profilesErr) console.log(`   Error: ${profilesErr.message}`);

// Step 4: schools (delete all)
console.log("\n--- Step 4: schools ---");
const { data: schoolsDeleted, error: schoolsErr } = await sb
  .from("schools")
  .delete()
  .neq("id", "00000000-0000-0000-0000-000000000000")
  .select("id");
console.log(`✅ schools: ${schoolsDeleted?.length ?? 0} rows deleted`);
if (schoolsErr) console.log(`   Error: ${schoolsErr.message}`);

// Step 5: super_admins (keep only avenixlabsadmin)
console.log("\n--- Step 5: super_admins ---");
const { data: saDeleted, error: saErr } = await sb
  .from("super_admins")
  .delete()
  .neq("user_id", KEEP_USER_ID)
  .select("id");
console.log(`✅ super_admins: ${saDeleted?.length ?? 0} rows deleted (kept avenixlabsadmin)`);
if (saErr) console.log(`   Error: ${saErr.message}`);

// Step 6: auth.users (delete all except the super admin)
console.log("\n--- Step 6: auth.users ---");
// We need to get all user IDs from profiles we deleted, then delete them from auth
const { data: deletedProfiles } = await sb
  .from("profiles")
  .select("id")
  .neq("id", KEEP_USER_ID);  // This won't work since we already deleted them

// Actually, let's get the user IDs we need to delete from what we know
const userIdsToDelete = [
  "5b99b894-0f0d-49a8-ba4e-e3a9cd9b283a", // chinaza okeke
  "ea8748c0-d0ad-4ed5-a89d-464dd4cb84c4", // chukundi okerike
  "404a9048-ff0e-4bda-9b9f-e4453ce67498", // Grace Adeyemi (principal@demo)
  "86b96c6c-7730-4932-ad0c-877db6491f06", // Tunde Bello (bursar@demo)
  "5f4987a0-0f88-4dd8-874d-ed6284fb9014", // Ngozi Okafor (teacher@demo)
  "d382a6c9-c049-4976-ae8d-a942c016775d", // Mr Chukwu (parent@demo)
  "bb0264f3-7dae-4634-a056-7c9f857cbd79", // Ada Chukwu (student@demo)
  "6b035683-36a4-4a77-aec5-0e0130ba0933", // chibuzor ororo
  "a2fa2caf-bdaf-4b83-88e2-b3c81785d40e", // imbeniola andre
  "7bb5034f-27d9-47be-961e-a52e7a95ae8e", // bolaji dada
  "56491b99-ab49-4de7-9a34-f37eb7d22439", // dada ayodele
  "f3c44662-2414-4a63-8871-392c05fc5a63", // omobolaji dada
  "d1458f10-a21d-4677-96f7-10656db45bd4", // eze Shobi
  "86afdcc1-d976-4551-862d-9884a4d2cd2f", // David joe
  "caa70709-99a4-48e4-927c-ec6705dd15d8", // Eniola Dada (owner ogadap)
  "1fddce95-e8a6-4389-99e5-36b3dd4d7a2e", // b44-test-sadmin
  "c7c1bb56-ce1b-4473-8f74-83b7d7120d37", // Test Owner (B44 CAC)
  "d2a76805-c54e-43d7-bed3-d60a24b79423", // Tunde peri
  "2ca7c551-defa-4c70-bad0-0c11b2cb9d12", // Eniola Dada (principal ogadap)
  "617197c9-de76-4373-9fb3-002dcc7f0527", // Miss adepoju
  "2e3f086e-9562-4935-b458-112dafbf4d6e", // Chibuzo Okeke
  "5e7c2d3d-6a21-4c1d-882e-eacc45092bbd", // Mrs Akintola
  "897e0b32-5065-47ca-9c94-58c43560251c", // olawole samson
  "5025cb37-b926-4609-b65b-9c2d021438a0", // Test Parent
  "bb2f67f1-8474-4242-8227-ff34c020faeb", // Austin Pablo
  "4f0d9760-44e2-499d-b2a4-bf40fbbd30b8", // imbe babilon
  "e2d9a51e-da77-4b6b-99ab-bf930c4528d2", // austin sapa
];

let authDeleted = 0;
let authFailed = 0;
for (const userId of userIdsToDelete) {
  const { error } = await sb.auth.admin.deleteUser(userId);
  if (error) {
    console.log(`  ⚠️  Failed to delete auth user ${userId}: ${error.message.slice(0, 80)}`);
    authFailed++;
  } else {
    authDeleted++;
  }
}
console.log(`✅ auth.users: ${authDeleted} deleted, ${authFailed} failed`);

console.log("\n" + "=".repeat(70));
console.log("WIPE COMPLETE — STARTING VERIFICATION");
console.log("=".repeat(70));

// VERIFICATION
console.log("\n--- Verification: row counts ---");
const verifyTables = [
  "pupils", "classes", "fee_structures", "fee_overrides", "pupil_fees",
  "payments", "invoices", "subscriptions", "past_questions", "shared_notes",
  "teacher_subjects", "audit_logs", "schools", "profiles", "user_roles", "super_admins"
];

let allClean = true;
for (const table of verifyTables) {
  const { count, error } = await sb.from(table).select("*", { count: "exact", head: true });
  if (error) {
    console.log(`  ${table}: ERROR - ${error.message.slice(0, 60)}`);
  } else {
    const status = count === 0 ? "✅ CLEAN (0 rows)" : 
                   (table === "profiles" || table === "user_roles" || table === "super_admins") && count === 1 ? "✅ KEEP (1 row — super admin)" :
                   `⚠️  ${count} rows remain`;
    console.log(`  ${table}: ${status}`);
    if (count > 0 && !((table === "profiles" || table === "user_roles" || table === "super_admins") && count === 1)) {
      allClean = false;
    }
  }
}

// Verify the kept super admin specifically
console.log("\n--- Verification: kept super admin ---");
const { data: keptProfile } = await sb.from("profiles").select("email, full_name").eq("id", KEEP_USER_ID).maybeSingle();
console.log(`  Profile: ${keptProfile?.email} (${keptProfile?.full_name})`);

const { data: keptRole } = await sb.from("user_roles").select("role").eq("user_id", KEEP_USER_ID).maybeSingle();
console.log(`  Role: ${keptRole?.role}`);

const { data: keptSA } = await sb.from("super_admins").select("user_id").eq("user_id", KEEP_USER_ID).maybeSingle();
console.log(`  Super admin entry: ${keptSA ? "present" : "MISSING"}`);

console.log(`\n${allClean ? "✅ ALL TABLES CLEAN — wipe verified" : "⚠️  Some tables still have data — check above"}`);
