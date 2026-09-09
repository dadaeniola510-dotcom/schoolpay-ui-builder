import { createClient } from "@supabase/supabase-js";

const url = "https://qnixnrlqzpwyffkdxifs.supabase.co";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const sb = createClient(url, serviceKey, { auth: { persistSession: false } });

const TEST_SCHOOL_ID = "02e4c3d2-b809-4505-81ea-fcd3fd6c17c8"; // B44 Test Academy
const testEmail = `ai-student-test-${Date.now()}@b44test.edu`;
const testPassword = "Test1234!";

console.log(`Creating throwaway student: ${testEmail}`);

// 1. Create the auth user
const { data: authData, error: authErr } = await sb.auth.admin.createUser({
  email: testEmail,
  password: testPassword,
  email_confirm: true,
});

if (authErr) {
  console.error("Failed to create auth user:", authErr.message);
  process.exit(1);
}

const userId = authData.user.id;
console.log(`✅ Auth user created: ${userId}`);

// 2. Create user_roles entry (student role on the test school)
const { error: roleErr } = await sb.from("user_roles").insert({
  user_id: userId,
  role: "student",
  school_id: TEST_SCHOOL_ID,
});

if (roleErr) {
  console.error("Failed to create user_role:", roleErr.message);
  // Clean up the auth user
  await sb.auth.admin.deleteUser(userId);
  process.exit(1);
}
console.log("✅ User role (student) created");

// 3. Find or create a class for the test school
const { data: classes } = await sb.from("classes").select("id, name").eq("school_id", TEST_SCHOOL_ID).limit(5);
let classId = classes?.[0]?.id ?? null;
console.log(`Class: ${classes?.[0]?.name ?? "none"} (${classId})`);

// 4. Create a pupil record linked to this student user
const { data: pupil, error: pupilErr } = await sb.from("pupils").insert({
  school_id: TEST_SCHOOL_ID,
  class_id: classId,
  first_name: "AI Test",
  last_name: "Student",
  admission_no: `AI-TEST-${Date.now().toString().slice(-6)}`,
  student_user_id: userId,
}).select("id, first_name, last_name, admission_no, class_id").single();

if (pupilErr) {
  console.error("Failed to create pupil:", pupilErr.message);
  console.error("Details:", JSON.stringify(pupilErr));
  // Try without student_user_id to see if the column exists
  const { data: pupil2, error: pupilErr2 } = await sb.from("pupils").insert({
    school_id: TEST_SCHOOL_ID,
    class_id: classId,
    first_name: "AI Test",
    last_name: "Student",
    admission_no: `AI-TEST-${Date.now().toString().slice(-6)}`,
  }).select("id, first_name").single();
  if (pupilErr2) {
    console.error("Also failed without student_user_id:", pupilErr2.message);
  } else {
    console.log("✅ Pupil created (without student_user_id):", pupil2.id);
  }
} else {
  console.log(`✅ Pupil created: ${pupil.first_name} ${pupil.last_name} (${pupil.id})`);
}

// 5. Create a test note for the student's class (for school material grounding test)
if (classId) {
  const { data: note, error: noteErr } = await sb.from("notes").insert({
    school_id: TEST_SCHOOL_ID,
    class_id: classId,
    title: "Photosynthesis — SS2 Biology",
    body: "Photosynthesis is the process by which green plants use sunlight to make food from carbon dioxide and water. The general equation is: 6CO2 + 6H2O + light energy → C6H12O6 + 6O2. The process occurs in two stages: the light-dependent reactions (in the thylakoids) and the Calvin cycle (in the stroma). Chlorophyll in the chloroplasts absorbs light, mainly red and blue wavelengths, reflecting green. The light energy is used to split water molecules (photolysis), releasing oxygen as a by-product. The overall purpose is to convert light energy into chemical energy stored in glucose.",
  }).select("id, title").single();

  if (noteErr) {
    console.log("Note creation:", noteErr.message.slice(0, 100));
  } else {
    console.log(`✅ Test note created: "${note.title}" (${note.id})`);
  }
}

// 6. Print credentials for testing
console.log("\n=== TEST STUDENT CREDENTIALS ===");
console.log(`Email: ${testEmail}`);
console.log(`Password: ${testPassword}`);
console.log(`School: B44 Test Academy (${TEST_SCHOOL_ID})`);
console.log(`User ID: ${userId}`);
console.log("=================================");
