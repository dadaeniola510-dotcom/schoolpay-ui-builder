import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL ?? "";
const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
const apiUrl = m ? `https://${m[1]}.supabase.co` : url;

const sb = createClient(apiUrl, key, { auth: { persistSession: false } });

// Use the b44test school (from AGENTS.md)
const SCHOOL_ID = "02e4c3d2-b809-4505-81ea-fcd3fd6c17c8";
const TEST_EMAIL = "delete-test-teacher@b44test.edu";
const TEST_PASSWORD = "Test1234!";

// 1. Create the auth user
const { data: user, error: createErr } = await sb.auth.admin.createUser({
  email: TEST_EMAIL,
  password: TEST_PASSWORD,
  email_confirm: true,
  user_metadata: { school_id: SCHOOL_ID, role: "teacher" },
});

if (createErr) {
  console.error("CREATE_USER_ERROR:", createErr.message);
  process.exit(1);
}

console.log("USER_CREATED:", user.user.id);

// 2. Create user_roles row
const { error: roleErr } = await sb.from("user_roles").insert({
  user_id: user.user.id,
  school_id: SCHOOL_ID,
  role: "teacher",
});

if (roleErr) {
  console.error("ROLE_INSERT_ERROR:", roleErr.message);
  // Clean up the auth user
  await sb.auth.admin.deleteUser(user.user.id);
  process.exit(1);
}

console.log("ROLE_ASSIGNED: teacher");
console.log("EMAIL:", TEST_EMAIL);
console.log("PASSWORD:", TEST_PASSWORD);
console.log("USER_ID:", user.user.id);
