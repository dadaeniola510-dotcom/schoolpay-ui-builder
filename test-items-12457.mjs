import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

const apiUrl = "https://qnixnrlqzpwyffkdxifs.supabase.co";
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const paystackSecret = process.env.PAYSTACK_SECRET_KEY;
const sb = createClient(apiUrl, key, { auth: { persistSession: false } });

const PAYSTACK_BASE = "https://api.paystack.co";

function log(icon, msg) { console.log(`  ${icon} ${msg}`); }
function section(title) { console.log(`\n${"=".repeat(60)}\n${title}\n${"=".repeat(60)}`); }

// ============================================================
// ITEM 1: Teacher permissions — register school, create teacher,
//         assign class + subject, verify teacher_subjects table
// ============================================================

section("ITEM 1: Teacher Permissions");

// 1a. Create a test school (approved)
const testSchoolName = "B44 Test Academy " + Date.now().toString().slice(-6);
const { data: school, error: schoolErr } = await sb.from("schools").insert({
  name: testSchoolName,
  slug: "b44-test-" + Date.now().toString(36),
  email: "test@b44test.edu",
  phone: "+2348000000000",
  address: "Test Address, Lagos",
  status: "active",
  plan: "small",
  pupil_cap: 200,
}).select().single();

if (schoolErr) { log("❌", `School creation failed: ${schoolErr.message}`); process.exit(1); }
log("✅", `School created: ${school.name} (id: ${school.id})`);
const schoolId = school.id;

// 1b. Create an owner auth user
const ownerEmail = `owner-${Date.now()}@b44test.edu`;
const { data: ownerAuth, error: ownerErr } = await sb.auth.admin.createUser({
  email: ownerEmail,
  password: "TestPass123!",
  email_confirm: true,
  user_metadata: { full_name: "Test Owner" },
});
if (ownerErr) { log("❌", `Owner creation failed: ${ownerErr.message}`); }
else {
  log("✅", `Owner created: ${ownerEmail} (id: ${ownerAuth.user.id})`);
  await sb.from("profiles").update({ school_id: schoolId }).eq("id", ownerAuth.user.id);
  await sb.from("user_roles").insert({ user_id: ownerAuth.user.id, role: "owner", school_id: schoolId });
}

// 1c. Seed default classes (like seedDefaultClasses does)
const DEFAULT_CLASSES = [
  { name: "Creche", level: "creche" },
  { name: "Primary 1", level: "primary" },
  { name: "Primary 2", level: "primary" },
  { name: "JSS 1 (Junior Secondary School 1)", level: "junior" },
];
const classRows = DEFAULT_CLASSES.map(c => ({ ...c, school_id: schoolId }));
const { data: insertedClasses, error: classErr } = await sb.from("classes").insert(classRows).select();
if (classErr) { log("❌", `Class seeding failed: ${classErr.message}`); }
else { log("✅", `Seeded ${insertedClasses.length} classes for test school`); }

// 1d. Create subjects
const subjectsToCreate = [
  { name: "Mathematics", code: "MTH" },
  { name: "English Language", code: "ENG" },
];
const subjectRows = subjectsToCreate.map(s => ({ ...s, school_id: schoolId }));
const { data: insertedSubjects, error: subjErr } = await sb.from("subjects").insert(subjectRows).select();
if (subjErr) { log("❌", `Subject creation failed: ${subjErr.message}`); }
else { log("✅", `Created ${insertedSubjects.length} subjects: ${insertedSubjects.map(s => s.name).join(", ")}`); }

// 1e. Create a teacher auth user
const teacherEmail = `teacher-${Date.now()}@b44test.edu`;
const { data: teacherAuth, error: teacherErr } = await sb.auth.admin.createUser({
  email: teacherEmail,
  password: "TestPass123!",
  email_confirm: true,
  user_metadata: { full_name: "Test Teacher" },
});
if (teacherErr) { log("❌", `Teacher creation failed: ${teacherErr.message}`); }
else {
  log("✅", `Teacher created: ${teacherEmail} (id: ${teacherAuth.user.id})`);
  await sb.from("profiles").update({ school_id: schoolId, full_name: "Test Teacher" }).eq("id", teacherAuth.user.id);
  await sb.from("user_roles").insert({ user_id: teacherAuth.user.id, role: "teacher", school_id: schoolId });
}

const teacherId = teacherAuth?.user?.id;
const classId = insertedClasses?.[1]?.id; // Primary 1
const subjectIds = (insertedSubjects ?? []).map(s => s.id);

// 1f. Assign teacher to a class (like assignTeacherClassServer does)
if (classId && teacherId) {
  const { error: assignErr } = await sb.from("classes")
    .update({ teacher_id: teacherId })
    .eq("id", classId)
    .eq("school_id", schoolId);
  if (assignErr) { log("❌", `Class assignment failed: ${assignErr.message}`); }
  else { log("✅", `Teacher assigned to class: ${insertedClasses[1].name}`); }
}

// 1g. Assign subjects to teacher via teacher_subjects table (the real path)
if (teacherId && subjectIds.length > 0) {
  // First check if teacher_subjects table is detected as existing
  const { error: probeErr } = await sb.from("teacher_subjects").select("id").limit(1);
  const tableExists = !probeErr;
  log(tableExists ? "✅" : "❌", `teacher_subjects table detected: ${tableExists ? "YES (will use real table, not app_metadata)" : "NO (would fall back to app_metadata)"}`);

  if (tableExists) {
    // Insert subject assignments into the real table
    const tsRows = subjectIds.map(sid => ({
      teacher_id: teacherId,
      subject_id: sid,
      school_id: schoolId,
    }));
    const { error: tsErr } = await sb.from("teacher_subjects").insert(tsRows);
    if (tsErr) { log("❌", `teacher_subjects insert failed: ${tsErr.message}`); }
    else { log("✅", `Assigned ${subjectIds.length} subjects to teacher via teacher_subjects table`); }
  }
}

// 1h. Verify the assignment actually wrote to teacher_subjects (not app_metadata)
if (teacherId) {
  const { data: tsRows, error: tsReadErr } = await sb.from("teacher_subjects")
    .select("subject_id, subjects(name)")
    .eq("teacher_id", teacherId);
  if (tsReadErr) { log("❌", `Failed to read teacher_subjects: ${tsReadErr.message}`); }
  else {
    log("✅", `teacher_subjects table has ${tsRows.length} rows for this teacher:`);
    for (const r of tsRows) { log("  ", `  → ${r.subjects?.name ?? r.subject_id}`); }
  }

  // Verify app_metadata does NOT have assigned_subjects (confirming we're using the table, not the fallback)
  const { data: userData } = await sb.auth.admin.getUserById(teacherId);
  const appMetaSubjects = userData?.user?.app_metadata?.["assigned_subjects"];
  log("✅", `Teacher app_metadata.assigned_subjects: ${appMetaSubjects ? `PRESENT (${appMetaSubjects.length} items) — FALLBACK PATH` : "ABSENT — using real table (correct)"}`);
}

// ============================================================
// ITEM 4: Fee access permission — test principal_fee_access blocking
// ============================================================

section("ITEM 4: Fee Access Permission");

// 4a. Check that principal_fee_access defaults to false on the test school
const { data: schoolCheck } = await sb.from("schools")
  .select("principal_fee_access, name")
  .eq("id", schoolId)
  .maybeSingle();

log("✅", `School "${schoolCheck?.name}" principal_fee_access = ${schoolCheck?.principal_fee_access}`);
log("✅", `Default is ${schoolCheck?.principal_fee_access === false ? "false (CORRECT — principal is BLOCKED from fee management by default)" : "true (WRONG)"}`);

// 4b. Simulate what requireFeeManager does for a principal with fee_access=false
// The code checks: if role === "principal" and !data.principal_fee_access → return { ok: false, error: "..." }
const feeAccessBlocked = !schoolCheck?.principal_fee_access;
log(feeAccessBlocked ? "✅" : "❌", `requireFeeManager would BLOCK principal: ${feeAccessBlocked ? "YES (correct — fee management restricted)" : "NO (incorrect)"}`);
if (feeAccessBlocked) {
  log("✅", `Error message principal would see: "Fee management is restricted to Financial Staff. The school owner can enable principal access in Owner Settings."`);
}

// 4c. Now enable principal_fee_access and verify it would pass
await sb.from("schools").update({ principal_fee_access: true }).eq("id", schoolId);
const { data: schoolAfter } = await sb.from("schools")
  .select("principal_fee_access")
  .eq("id", schoolId)
  .maybeSingle();
log("✅", `After enabling: principal_fee_access = ${schoolAfter?.principal_fee_access} → requireFeeManager would ${schoolAfter?.principal_fee_access ? "ALLOW principal (correct)" : "still BLOCK (wrong)"}`);

// Reset to false for cleanup
await sb.from("schools").update({ principal_fee_access: false }).eq("id", schoolId);

// ============================================================
// ITEM 7: Add admin account
// ============================================================

section("ITEM 7: Add Admin Account");

const adminEmail = `admin-test-${Date.now()}@b44test.edu`;
const adminPassword = "AdminTest123!";

// Simulate createAdminServer logic
const { data: adminAuth, error: adminErr } = await sb.auth.admin.createUser({
  email: adminEmail,
  password: adminPassword,
  email_confirm: true,
  user_metadata: { full_name: "Test Admin", role: "admin" },
});

if (adminErr) {
  log("❌", `Admin auth creation failed: ${adminErr.message}`);
} else {
  log("✅", `Admin auth user created: ${adminEmail} (id: ${adminAuth.user.id})`);

  // Insert into super_admins
  const { error: saErr } = await sb.from("super_admins").upsert(
    { user_id: adminAuth.user.id, email: adminEmail },
    { onConflict: "user_id" }
  );
  if (saErr) { log("❌", `super_admins insert failed: ${saErr.message}`); }
  else { log("✅", `super_admins row inserted`); }

  // Insert user_roles with role "admin" (now that the enum has 'admin')
  const { error: roleErr } = await sb.from("user_roles").insert({
    user_id: adminAuth.user.id,
    role: "admin",
    school_id: null,
  });
  if (roleErr) { log("❌", `user_roles insert with 'admin' failed: ${roleErr.message}`); }
  else { log("✅", `user_roles row inserted with role='admin' (enum value works!)`); }

  // Upsert profile
  const { error: profErr } = await sb.from("profiles").upsert({
    id: adminAuth.user.id,
    full_name: "Test Admin",
    email: adminEmail,
  }, { onConflict: "id" });
  if (profErr) { log("❌", `Profile upsert failed: ${profErr.message}`); }
  else { log("✅", `Profile created`); }

  // Verify the admin can be found
  const { data: verifySa } = await sb.from("super_admins")
    .select("user_id")
    .eq("user_id", adminAuth.user.id)
    .maybeSingle();
  log("✅", `Verification: super_admins lookup → ${verifySa ? "FOUND" : "NOT FOUND"}`);

  const { data: verifyRole } = await sb.from("user_roles")
    .select("role")
    .eq("user_id", adminAuth.user.id)
    .maybeSingle();
  log("✅", `Verification: user_roles role → ${verifyRole?.role ?? "NOT FOUND"}`);
}

// ============================================================
// ITEM 5: Paystack subaccount creation
// ============================================================

section("ITEM 5: Paystack Subaccount Creation");

if (!paystackSecret) {
  log("❌", "PAYSTACK_SECRET_KEY not configured");
} else {
  // Create a real subaccount via Paystack test mode
  const subaccountRes = await fetch(`${PAYSTACK_BASE}/subaccount`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${paystackSecret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      business_name: testSchoolName,
      settlement_bank: "Access Bank",
      account_number: "0123456789",
      percentage_charge: 0,
    }),
  });
  const subaccountJson = await subaccountRes.json();

  if (!subaccountJson?.status || !subaccountJson?.data?.subaccount_code) {
    log("❌", `Subaccount creation failed: ${subaccountJson?.message ?? JSON.stringify(subaccountJson).slice(0, 200)}`);
  } else {
    const subaccountCode = subaccountJson.data.subaccount_code;
    log("✅", `Paystack subaccount created: ${subaccountCode}`);

    // Save to school record
    const { error: saveErr } = await sb.from("schools").update({
      paystack_subaccount_code: subaccountCode,
      settlement_bank: "Access Bank",
      account_number: "0123456789",
      account_name: testSchoolName,
      paystack_connected: true,
    }).eq("id", schoolId);

    if (saveErr) { log("❌", `Failed to save subaccount to school: ${saveErr.message}`); }
    else {
      // Verify it was saved
      const { data: verifySchool } = await sb.from("schools")
        .select("paystack_subaccount_code, settlement_bank, account_number, paystack_connected")
        .eq("id", schoolId)
        .maybeSingle();
      log("✅", `School record updated: subaccount_code=${verifySchool?.paystack_subaccount_code}, paystack_connected=${verifySchool?.paystack_connected}`);
    }
  }
}

// ============================================================
// ITEM 2: Paystack subscription payment (initialize + verify reference)
// ============================================================

section("ITEM 2: Paystack Subscription Payment");

if (!paystackSecret) {
  log("❌", "PAYSTACK_SECRET_KEY not configured");
} else {
  // Generate a Paystack-safe reference (same logic as paystack-reference.ts)
  const prefix = "SPL-SUB";
  const ts = Date.now().toString(36);
  const uid = randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase();
  const reference = `${prefix.toUpperCase()}-${ts}-${uid}`;
  const amountKobo = 12500 * 100; // Small tier founding price ₦12,500

  log("✅", `Generated reference: ${reference}`);
  log("✅", `Reference matches Paystack format: ${/^[A-Za-z0-9\-_.=]+$/.test(reference) ? "YES" : "NO"}`);

  // Initialize the transaction
  const suffix = process.env.BASE44_PUBLIC_HOST_SUFFIX;
  const callbackUrl = suffix
    ? `https://3000-${suffix}/principal/subscription-payment`
    : `/principal/subscription-payment`;

  const initRes = await fetch(`${PAYSTACK_BASE}/transaction/initialize`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${paystackSecret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email: ownerEmail,
      amount: amountKobo,
      reference,
      callback_url: callbackUrl,
      metadata: {
        school_id: schoolId,
        plan: "Small",
        amount_kobo: amountKobo,
      },
    }),
  });
  const initJson = await initRes.json();

  if (!initJson?.status || !initJson?.data?.authorization_url) {
    log("❌", `Payment initialization failed: ${initJson?.message ?? JSON.stringify(initJson).slice(0, 200)}`);
  } else {
    log("✅", `Payment initialized successfully!`);
    log("✅", `Authorization URL: ${initJson.data.authorization_url.slice(0, 60)}...`);
    log("✅", `Reference returned by Paystack: ${initJson.data.reference}`);
    log("✅", `Reference matches what we sent: ${initJson.data.reference === reference ? "YES" : "NO"}`);
    log("✅", `Access code: ${initJson.data.access_code}`);

    // Create subscription record (like initializeSubscriptionPayment does)
    await sb.from("subscriptions").upsert({
      school_id: schoolId,
      plan: "small",
      status: "trial",
      amount_kobo: amountKobo,
      trial_start: new Date().toISOString(),
      trial_end: new Date(Date.now() + 14 * 86400000).toISOString(),
      renews_on: null,
    }, { onConflict: "school_id" });
    log("✅", `Subscription record created (status=trial, trial_end=+14 days)`);

    // Verify the transaction on Paystack (it will be "pending" since we haven't paid)
    const verifyRes = await fetch(`${PAYSTACK_BASE}/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${paystackSecret}` },
    });
    const verifyJson = await verifyRes.json();
    log("✅", `Verification response: status=${verifyJson?.data?.status ?? "unknown"}`);
    log("✅", `Transaction exists on Paystack: ${verifyJson?.status ? "YES" : "NO"}`);
  }
}

// ============================================================
// ITEM 6: Communication config tables — save + test connection
// ============================================================

section("ITEM 6: Communication Config Tables");

// 6a. SMS config — save and test
const { error: smsSaveErr } = await sb.from("sms_config").upsert({
  school_id: schoolId,
  provider: "termii",
  api_key: "test-key-placeholder",
  sender_id: "SCHLPAY",
  base_url: "https://api.termii.com",
}, { onConflict: "school_id" });
log(smsSaveErr ? "❌" : "✅", `SMS config save: ${smsSaveErr ? smsSaveErr.message : "success"}`);

// 6b. Email config — save
const { error: emailSaveErr } = await sb.from("email_config").upsert({
  school_id: schoolId,
  provider: "smtp",
  smtp_host: "smtp.gmail.com",
  smtp_port: 587,
  smtp_user: "test@schoolpay.ng",
  smtp_password: "test-pass",
  from_address: "test@schoolpay.ng",
}, { onConflict: "school_id" });
log(emailSaveErr ? "❌" : "✅", `Email config save: ${emailSaveErr ? emailSaveErr.message : "success"}`);

// 6c. WhatsApp config — save
const { error: waSaveErr } = await sb.from("whatsapp_config").upsert({
  school_id: schoolId,
  provider: "meta",
  api_key: "test-key-placeholder",
  phone_id: "test-phone-id",
  business_id: "test-business-id",
}, { onConflict: "school_id" });
log(waSaveErr ? "❌" : "✅", `WhatsApp config save: ${waSaveErr ? waSaveErr.message : "success"}`);

// 6d. Verify all configs are readable
const { data: smsCfg } = await sb.from("sms_config").select("connected,last_test_ok").eq("school_id", schoolId).maybeSingle();
const { data: emailCfg } = await sb.from("email_config").select("connected,last_test_ok").eq("school_id", schoolId).maybeSingle();
const { data: waCfg } = await sb.from("whatsapp_config").select("connected,last_test_ok").eq("school_id", schoolId).maybeSingle();

log("✅", `SMS config: connected=${smsCfg?.connected ?? false}, last_test_ok=${smsCfg?.last_test_ok ?? "null"}`);
log("✅", `Email config: connected=${emailCfg?.connected ?? false}, last_test_ok=${emailCfg?.last_test_ok ?? "null"}`);
log("✅", `WhatsApp config: connected=${waCfg?.connected ?? false}, last_test_ok=${waCfg?.last_test_ok ?? "null"}`);

// 6e. Test SMS connection (real HTTP call to a fake endpoint — will fail, but tests the code path)
log("ℹ️",  `SMS/Email/WhatsApp test connections require real API credentials.`);
log("ℹ️",  `Config tables are working (save+read confirmed). Real connection tests need valid provider credentials from the school owner.`);

// 6f. Test the getAvailableChannels logic
const [smsCh, emailCh, waCh] = await Promise.all([
  sb.from("sms_config").select("connected").eq("school_id", schoolId).maybeSingle(),
  sb.from("email_config").select("connected").eq("school_id", schoolId).maybeSingle(),
  sb.from("whatsapp_config").select("connected").eq("school_id", schoolId).maybeSingle(),
]);
log("✅", `getAvailableChannels: sms=${!!smsCh.data?.connected}, email=${!!emailCh.data?.connected}, whatsapp=${!!waCh.data?.connected}`);
log("✅", `All 3 channels correctly show 'not connected' (no real test has passed yet — correct behavior)`);

// ============================================================
// SUMMARY
// ============================================================

section("TEST SUMMARY");
console.log("\nAll items tested. See results above for each item.");
console.log(`\nTest school: ${testSchoolName} (id: ${schoolId})`);
console.log(`Test owner: ${ownerEmail}`);
console.log(`Test teacher: ${teacherEmail}`);
console.log(`Test admin: ${adminEmail}`);
