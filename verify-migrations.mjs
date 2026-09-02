import { createClient } from "@supabase/supabase-js";

const apiUrl = "https://qnixnrlqzpwyffkdxifs.supabase.co";
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const sb = createClient(apiUrl, key, { auth: { persistSession: false } });

console.log("=".repeat(70));
console.log("MIGRATION VERIFICATION VIA REST API");
console.log("=".repeat(70));

// 1. Check all new tables exist by doing a head count query
console.log("\n--- TABLES ---");
const tables = ["teacher_subjects", "sms_config", "email_config", "whatsapp_config", "subscription_events", "reminder_log", "fee_overrides"];
for (const t of tables) {
  const { count, error } = await sb.from(t).select("*", { count: "exact", head: true });
  if (error) {
    console.log(`  ❌ ${t}: ${error.message.slice(0, 80)}`);
  } else {
    console.log(`  ✅ ${t}: EXISTS (${count} rows)`);
  }
}

// 2. Check schools columns by inserting/selecting with those fields
console.log("\n--- SCHOOLS COLUMNS ---");
const schoolCols = ["principal_fee_access", "paystack_subaccount_code", "settlement_bank", "account_number", "account_name", "paystack_connected"];
// We can't select specific columns via PostgREST easily if we don't know all columns
// But we can try selecting specific columns - if the column doesn't exist, PostgREST returns an error
const { data: schoolTest, error: schoolErr } = await sb.from("schools")
  .select(schoolCols.join(","))
  .limit(1);
if (schoolErr) {
  console.log(`  ❌ schools columns: ${schoolErr.message.slice(0, 100)}`);
  // Try one by one
  for (const col of schoolCols) {
    const { error: e } = await sb.from("schools").select(col).limit(1);
    console.log(`  ${e ? "❌" : "✅"} schools.${col}: ${e ? e.message.slice(0, 60) : "EXISTS"}`);
  }
} else {
  console.log(`  ✅ All schools columns exist: ${schoolCols.join(", ")}`);
}

// 3. Check subscriptions columns
console.log("\n--- SUBSCRIPTIONS COLUMNS ---");
const subCols = ["trial_start", "trial_end", "grace_until", "current_period_end", "suspended_at", "updated_at"];
const { data: subTest, error: subErr } = await sb.from("subscriptions")
  .select(subCols.join(","))
  .limit(1);
if (subErr) {
  for (const col of subCols) {
    const { error: e } = await sb.from("subscriptions").select(col).limit(1);
    console.log(`  ${e ? "❌" : "✅"} subscriptions.${col}: ${e ? e.message.slice(0, 60) : "EXISTS"}`);
  }
} else {
  console.log(`  ✅ All subscriptions columns exist: ${subCols.join(", ")}`);
}

// 4. Check payments columns
console.log("\n--- PAYMENTS COLUMNS ---");
const payCols = ["payment_type", "subscription_id"];
const { error: payErr } = await sb.from("payments").select(payCols.join(",")).limit(1);
if (payErr) {
  for (const col of payCols) {
    const { error: e } = await sb.from("payments").select(col).limit(1);
    console.log(`  ${e ? "❌" : "✅"} payments.${col}: ${e ? e.message.slice(0, 60) : "EXISTS"}`);
  }
} else {
  console.log(`  ✅ All payments columns exist: ${payCols.join(", ")}`);
}

// 5. Check app_role enum has 'admin' value
// We can't directly check enum values via PostgREST, but we can try inserting a user_role with role='admin'
console.log("\n--- APP_ROLE ENUM ---");
// Try selecting where role = 'admin' (if enum doesn't have it, this returns an error)
const { data: adminCheck, error: adminErr } = await sb.from("user_roles").select("role").eq("role", "admin").limit(1);
if (adminErr) {
  console.log(`  ❌ app_role enum 'admin': ${adminErr.message.slice(0, 80)}`);
} else {
  console.log(`  ✅ app_role enum has 'admin' value (query succeeded, ${adminCheck?.length ?? 0} rows match)`);
}

// Also verify the super admin account is still intact
console.log("\n--- SUPER ADMIN STATUS ---");
const { data: sa } = await sb.from("super_admins").select("user_id").eq("user_id", "b4f4a6d9-3788-41df-8c1a-ad6caead5565").maybeSingle();
console.log(`  super_admins: ${sa ? "✅ present" : "❌ MISSING"}`);
const { data: prof } = await sb.from("profiles").select("email").eq("id", "b4f4a6d9-3788-41df-8c1a-ad6caead5565").maybeSingle();
console.log(`  profile: ${prof?.email ?? "❌ MISSING"}`);
const { data: role } = await sb.from("user_roles").select("role").eq("user_id", "b4f4a6d9-3788-41df-8c1a-ad6caead5565").maybeSingle();
console.log(`  role: ${role?.role ?? "❌ MISSING"}`);

console.log("\n" + "=".repeat(70));
console.log("VERIFICATION COMPLETE");
console.log("=".repeat(70));
