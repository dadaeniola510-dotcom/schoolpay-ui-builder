import { createClient } from "@supabase/supabase-js";

const apiUrl = "https://qnixnrlqzpwyffkdxifs.supabase.co";
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const sb = createClient(apiUrl, key, { auth: { persistSession: false } });

console.log("=".repeat(80));
console.log("FULL DATA AUDIT FOR DELETION APPROVAL");
console.log("=".repeat(80));

// 1. Super admins
console.log("\n### SUPER ADMINS ###");
const { data: superAdmins, error: saErr } = await sb.from("super_admins").select("*");
if (saErr) {
  console.log("Error:", saErr.message);
} else {
  for (const sa of superAdmins ?? []) {
    // Try to get email from auth
    const { data: userData } = await sb.auth.admin.getUserById(sa.user_id ?? sa.id);
    console.log(`  - Email: ${userData?.user?.email ?? "unknown"} | id: ${sa.user_id ?? sa.id} | table id: ${sa.id}`);
  }
  console.log(`Total super admins: ${superAdmins?.length ?? 0}`);
}

// 2. Schools
console.log("\n### SCHOOLS ###");
const { data: schools, error: sErr } = await sb.from("schools").select("*");
if (sErr) {
  console.log("Error:", sErr.message);
} else {
  for (const s of schools ?? []) {
    console.log(`  - Name: ${s.name} | id: ${s.id} | status: ${s.status ?? "N/A"} | pricing_tier: ${s.pricing_tier ?? "N/A"}`);
  }
  console.log(`Total schools: ${schools?.length ?? 0}`);
}

// 3. All auth users
console.log("\n### ALL AUTH USERS ###");
const { data: authUsers, error: auErr } = await sb.auth.admin.listUsers({ page: 1, perPage: 1000 });
if (auErr) {
  console.log("Error:", auErr.message);
} else {
  console.log(`Total auth users: ${authUsers?.users?.length ?? 0}`);
  for (const u of authUsers?.users ?? []) {
    console.log(`  - Email: ${u.email} | id: ${u.id} | created: ${u.created_at} | confirmed: ${u.email_confirmed_at ? "yes" : "no"}`);
  }
}

// 4. Profiles
console.log("\n### PROFILES ###");
const { data: profiles, error: pErr } = await sb.from("profiles").select("*");
if (pErr) {
  console.log("Error:", pErr.message);
} else {
  console.log(`Total profiles: ${profiles?.length ?? 0}`);
  for (const p of profiles ?? []) {
    console.log(`  - Email: ${p.email} | Name: ${p.full_name} | id: ${p.id}`);
  }
}

// 5. User roles
console.log("\n### USER ROLES (email, role, school) ###");
const { data: roles, error: rErr } = await sb.from("user_roles").select("user_id, role, school_id, schools(name)");
if (rErr) {
  console.log("Error:", rErr.message);
} else {
  console.log(`Total user_roles: ${roles?.length ?? 0}`);
  for (const r of roles ?? []) {
    // Get email from auth
    const { data: userData } = await sb.auth.admin.getUserById(r.user_id);
    const email = userData?.user?.email ?? "unknown";
    const schoolName = r.schools?.name ?? "N/A";
    console.log(`  - Email: ${email} | Role: ${r.role} | School: ${schoolName} | user_id: ${r.user_id}`);
  }
}

// 6. Pupils count per school
console.log("\n### PUPILS PER SCHOOL ###");
const { data: pupils, error: puErr } = await sb.from("pupils").select("id, first_name, last_name, admission_no, school_id, schools(name)");
if (puErr) {
  console.log("Error:", puErr.message);
} else {
  console.log(`Total pupils: ${pupils?.length ?? 0}`);
  for (const p of pupils ?? []) {
    console.log(`  - ${p.first_name} ${p.last_name} | Admission: ${p.admission_no} | School: ${p.schools?.name ?? "N/A"}`);
  }
}

// 7. Classes
console.log("\n### CLASSES ###");
const { data: classes, error: cErr } = await sb.from("classes").select("id, name, school_id, schools(name), teacher_id");
if (cErr) {
  console.log("Error:", cErr.message);
} else {
  console.log(`Total classes: ${classes?.length ?? 0}`);
  for (const c of classes ?? []) {
    console.log(`  - Name: ${c.name} | School: ${c.schools?.name ?? "N/A"}`);
  }
}

// 8. Fee structures
console.log("\n### FEE STRUCTURES ###");
const { data: fees, error: fErr } = await sb.from("fee_structures").select("id, name, school_id, schools(name), amount, term");
if (fErr) {
  console.log("Error (fee_structures):", fErr.message);
} else {
  console.log(`Total fee_structures: ${fees?.length ?? 0}`);
  for (const f of fees ?? []) {
    console.log(`  - Name: ${f.name} | School: ${f.schools?.name ?? "N/A"} | Amount: ${f.amount} | Term: ${f.term}`);
  }
}

// 9. Payments
console.log("\n### PAYMENTS ###");
const { data: payments, error: payErr } = await sb.from("payments").select("id, school_id, schools(name), amount, status, created_at");
if (payErr) {
  console.log("Error:", payErr.message);
} else {
  console.log(`Total payments: ${payments?.length ?? 0}`);
  for (const p of payments ?? []) {
    console.log(`  - School: ${p.schools?.name ?? "N/A"} | Amount: ${p.amount} | Status: ${p.status}`);
  }
}

// 10. Invoices
console.log("\n### INVOICES ###");
const { data: invoices, error: invErr } = await sb.from("invoices").select("id, school_id, schools(name), amount, status");
if (invErr) {
  console.log("Error:", invErr.message);
} else {
  console.log(`Total invoices: ${invoices?.length ?? 0}`);
  for (const i of invoices ?? []) {
    console.log(`  - School: ${i.schools?.name ?? "N/A"} | Amount: ${i.amount} | Status: ${i.status}`);
  }
}

// 11. Subscriptions
console.log("\n### SUBSCRIPTIONS ###");
const { data: subs, error: subErr } = await sb.from("subscriptions").select("*");
if (subErr) {
  console.log("Error:", subErr.message);
} else {
  console.log(`Total subscriptions: ${subs?.length ?? 0}`);
  for (const s of subs ?? []) {
    console.log(`  - School: ${s.school_id} | Plan: ${s.plan ?? "N/A"} | Status: ${s.status ?? "N/A"}`);
  }
}

// 12. Any other tables with school_id
console.log("\n### TABLES WITH school_id ###");
const tablesToCheck = ["pupils", "classes", "fee_structures", "payments", "invoices", "subscriptions", "user_roles", "teacher_subjects", "fee_overrides", "pupil_fees", "shared_notes", "past_questions", "audit_logs"];
for (const t of tablesToCheck) {
  const { count, error: cntErr } = await sb.from(t).select("*", { count: "exact", head: true });
  if (cntErr) {
    console.log(`  ${t}: ERROR - ${cntErr.message.slice(0, 80)}`);
  } else {
    console.log(`  ${t}: ${count ?? 0} rows`);
  }
}

console.log("\n" + "=".repeat(80));
console.log("AUDIT COMPLETE");
console.log("=".repeat(80));
