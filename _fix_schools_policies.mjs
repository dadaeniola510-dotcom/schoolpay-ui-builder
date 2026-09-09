import pg from "pg";
const { Client } = pg;

const password = process.env.SUPABASE_DB_PASSWORD;
const ref = "qnixnrlqzpwyffkdxifs";

const c = new Client({
  host: "aws-1-eu-west-1.pooler.supabase.com",
  port: 6543, user: `postgres.${ref}`, password, database: "postgres",
  connectionTimeoutMillis: 10000, ssl: { rejectUnauthorized: false },
});

await c.connect();

// Show all policies on schools
const p = await c.query("SELECT policyname, cmd, qual, with_check FROM pg_policies WHERE tablename = 'schools' AND schemaname = 'public'");
console.log("Current policies on schools:");
for (const row of p.rows) {
  console.log(`  ${row.policyname} (${row.cmd}): qual=${row.qual?.slice(0,100)} with_check=${row.with_check?.slice(0,100)}`);
}

// Drop the overly permissive old policies
const dropStatements = [
  "DROP POLICY IF EXISTS auth_read ON public.schools;",
  "DROP POLICY IF EXISTS auth_write ON public.schools;",
];

for (const stmt of dropStatements) {
  try { await c.query(stmt); console.log("  ✅", stmt); }
  catch (e) { console.log("  ⚠️", e.message.slice(0, 100)); }
}

// Check anon_read_active_schools - keep it but verify it's not too broad
const anonP = await c.query("SELECT policyname, qual FROM pg_policies WHERE tablename = 'schools' AND policyname = 'anon_read_active_schools'");
if (anonP.rows.length > 0) {
  console.log("\nanon_read_active_schools qual:", anonP.rows[0].qual);
  // This might allow anon to read active schools - check if it exposes sensitive data
  // If it does, we should drop it or restrict it
}

// Verify final state
const finalP = await c.query("SELECT policyname, cmd FROM pg_policies WHERE tablename = 'schools' AND schemaname = 'public'");
console.log("\nFinal policies on schools:", finalP.rows.map(r => `${r.policyname} (${r.cmd})`));

// Verify student can now only see their own school
// (We'll verify this in the test scripts)

await c.end();
process.exit(0);
