import { createClient } from "@supabase/supabase-js";
const apiUrl = "https://qnixnrlqzpwyffkdxifs.supabase.co";
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const sb = createClient(apiUrl, key, { auth: { persistSession: false } });

// Check super_admins table
const { data: sa, error: saErr } = await sb.from("super_admins").select("*").limit(5);
console.log("super_admins:", saErr ? `ERROR: ${saErr.message}` : `${sa?.length ?? 0} rows`);

// Check all teachers with their roles and school
const { data: teachers, error: tErr } = await sb.from("user_roles").select("user_id,role,school_id,schools(id,name)").eq("role","teacher");
console.log("teachers:", tErr ? `ERROR: ${tErr.message}` : `${teachers?.length ?? 0} teachers`);

// Check for orphaned pupils (no class_id)
const { data: orphanPupils, error: pErr } = await sb.from("pupils").select("id,first_name,last_name,admission_no,school_id,class_id,schools(id,name)").is("class_id", null);
console.log("orphaned pupils:", pErr ? `ERROR: ${pErr.message}` : `${orphanPupils?.length ?? 0} pupils without class`);

// Check unassigned teachers (no class and no subjects)
if (teachers && teachers.length > 0) {
  for (const t of teachers) {
    // Check if they have a class assigned
    const { data: cls } = await sb.from("classes").select("id,name").eq("teacher_id", t.user_id).maybeSingle();
    // Check app_metadata for subjects
    const { data: userData } = await sb.auth.admin.getUserById(t.user_id);
    const subjects = userData?.user?.app_metadata?.["assigned_subjects"] ?? [];
    const profile = await sb.from("profiles").select("full_name,email").eq("id", t.user_id).maybeSingle();
    const schoolName = t.schools?.name ?? "unknown";
    const teacherName = profile.data?.full_name ?? "unknown";
    const email = profile.data?.email ?? "unknown";
    const hasClass = !!cls;
    const hasSubjects = subjects.length > 0;
    if (!hasClass && !hasSubjects) {
      console.log(`UNASSIGNED: ${teacherName} (${email}) - school: ${schoolName} - user_id: ${t.user_id}`);
    }
  }
}

// List orphaned pupils with details
if (orphanPupils && orphanPupils.length > 0) {
  console.log("\n--- Orphaned Pupils (no class) ---");
  for (const p of orphanPupils) {
    const schoolName = p.schools?.name ?? "unknown";
    console.log(`${p.first_name} ${p.last_name} - ID: ${p.admission_no} - School: ${schoolName}`);
  }
}

// Check Miss Adepoju specifically
const { data: adepoju } = await sb.from("profiles").select("id,full_name,email").ilike("full_name", "%Adepoju%").maybeSingle();
if (adepoju) {
  console.log("\n--- Miss Adepoju ---");
  console.log("ID:", adepoju.id, "Name:", adepoju.full_name, "Email:", adepoju.email);
  const { data: cls } = await sb.from("classes").select("id,name").eq("teacher_id", adepoju.id).maybeSingle();
  console.log("Class assigned:", cls ? cls.name : "NONE");
  const { data: userData } = await sb.auth.admin.getUserById(adepoju.id);
  const subjects = userData?.user?.app_metadata?.["assigned_subjects"] ?? [];
  console.log("Subject IDs (app_metadata):", subjects.length > 0 ? subjects.join(",") : "NONE");
} else {
  console.log("\nMiss Adepoju not found in profiles");
  // Try searching by email
  const { data: byEmail } = await sb.from("profiles").select("id,full_name,email").ilike("email", "%adepoju%").maybeSingle();
  if (byEmail) {
    console.log("Found by email:", byEmail.full_name, byEmail.email);
  }
}

// Check existing subscription
const { data: subs } = await sb.from("subscriptions").select("*");
console.log("\n--- Subscriptions ---");
console.log(JSON.stringify(subs, null, 2));

// Check payments
const { data: pays } = await sb.from("payments").select("*");
console.log("\n--- Payments ---");
console.log(JSON.stringify(pays, null, 2));
