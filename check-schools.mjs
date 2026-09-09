const url = process.env.SUPABASE_URL ?? "";
const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
const apiUrl = m ? "https://" + m[1] + ".supabase.co" : url;
const { createClient } = await import("@supabase/supabase-js");
const sb = createClient(apiUrl, key, { auth: { persistSession: false } });

// Count schools by status
const { data: schools, error } = await sb.from("schools").select("id, name, status").order("name");
if (error) { console.error("Error:", error.message); process.exit(1); }
console.log("Total schools: " + schools.length);
const byStatus = {};
for (const s of schools) { byStatus[s.status] = (byStatus[s.status] ?? 0) + 1; }
console.log("By status:", byStatus);
console.log("\nAll schools:");
for (const s of schools) console.log("  " + s.id.slice(0,8) + " | " + (s.status || "?").padEnd(10) + " | " + s.name);

// Count classes
const { count: classCount } = await sb.from("classes").select("id", { count: "exact", head: true });
console.log("\nTotal classes: " + classCount);

// Count pupils
const { count: pupilCount } = await sb.from("pupils").select("id", { count: "exact", head: true });
console.log("Total pupils: " + pupilCount);

// Count user_roles with principal role
const { count: principalCount } = await sb.from("user_roles").select("id", { count: "exact", head: true }).eq("role", "principal");
console.log("Total principal roles: " + principalCount);

// Check if campuses table exists
const { error: campusErr } = await sb.from("campuses").select("id").limit(1);
console.log("\ncampuses table exists: " + (!campusErr || !campusErr.message.includes("does not exist")));
if (campusErr) console.log("  Error: " + campusErr.message);

// Check user_roles columns
const { data: urSample } = await sb.from("user_roles").select("*").limit(1);
if (urSample && urSample[0]) {
  console.log("\nuser_roles columns: " + Object.keys(urSample[0]).join(", "));
}

// Check classes columns
const { data: clsSample } = await sb.from("classes").select("*").limit(1);
if (clsSample && clsSample[0]) {
  console.log("classes columns: " + Object.keys(clsSample[0]).join(", "));
}

// Check pupils columns
const { data: pupSample } = await sb.from("pupils").select("*").limit(1);
if (pupSample && pupSample[0]) {
  console.log("pupils columns: " + Object.keys(pupSample[0]).join(", "));
}
