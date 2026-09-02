import pg from "pg";
import { readFileSync } from "fs";
const { Pool } = pg;

const projectRef = "qnixnrlqzpwyffkdxifs";
const password = process.env.SUPABASE_DB_PASSWORD;

// Read the migration SQL
const sql = readFileSync("/app/supabase/APPLY_ALL_MIGRATIONS.sql", "utf8");

// Try direct connection (IPv6)
const configs = [
  { name: "direct-ipv6", host: `db.${projectRef}.supabase.co`, port: 5432, user: "postgres", password },
  { name: "pooler-us-east-1", host: "aws-0-us-east-1.pooler.supabase.com", port: 6543, user: `postgres.${projectRef}`, password },
  { name: "pooler-eu-west-1", host: "aws-0-eu-west-1.pooler.supabase.com", port: 6543, user: `postgres.${projectRef}`, password },
];

let client = null;
let usedConfig = null;

for (const cfg of configs) {
  console.log(`Trying ${cfg.name}...`);
  const pool = new Pool({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    database: "postgres",
    connectionTimeoutMillis: 10000,
    ssl: { rejectUnauthorized: false },
  });
  try {
    client = await pool.connect();
    usedConfig = cfg.name;
    console.log(`Connected via ${cfg.name}!`);
    break;
  } catch (e) {
    console.log(`  ${cfg.name} failed: ${e.message?.slice(0, 150)}`);
    await pool.end().catch(() => {});
  }
}

if (!client) {
  console.error("Could not connect to the database with any config.");
  process.exit(1);
}

// Apply migrations - execute the SQL
console.log("Applying migrations...");
try {
  await client.query(sql);
  console.log("Migrations applied successfully!");
} catch (e) {
  console.error("Migration error:", e.message?.slice(0, 500));
  // Try executing statement by statement
  console.log("Trying statement by statement...");
  const statements = sql.split(";").map(s => s.trim()).filter(s => s && !s.startsWith("--"));
  let success = 0, failed = 0;
  for (const stmt of statements) {
    try {
      await client.query(stmt);
      success++;
    } catch (err) {
      const msg = err.message?.slice(0, 100);
      // Skip "already exists" type errors
      if (msg.includes("already exists") || msg.includes("duplicate") || msg.includes("already")) {
        success++;
      } else {
        failed++;
        console.log(`  FAILED: ${msg}`);
      }
    }
  }
  console.log(`Statement-by-statement: ${success} succeeded, ${failed} failed`);
}

// Verify
const checks = [
  ["teacher_subjects", "SELECT count(*) as c FROM teacher_subjects"],
  ["schools.principal_fee_access", "SELECT principal_fee_access FROM schools LIMIT 1"],
  ["schools.paystack_subaccount_code", "SELECT paystack_subaccount_code FROM schools LIMIT 1"],
  ["subscriptions.trial_start", "SELECT trial_start FROM subscriptions LIMIT 1"],
  ["payments.payment_type", "SELECT payment_type FROM payments LIMIT 1"],
  ["sms_config", "SELECT count(*) as c FROM sms_config"],
  ["email_config", "SELECT count(*) as c FROM email_config"],
  ["whatsapp_config", "SELECT count(*) as c FROM whatsapp_config"],
  ["subscription_events", "SELECT count(*) as c FROM subscription_events"],
  ["reminder_log", "SELECT count(*) as c FROM reminder_log"],
  ["fee_overrides", "SELECT count(*) as c FROM fee_overrides"],
];

console.log("\n--- Verification ---");
for (const [label, query] of checks) {
  try {
    const r = await client.query(query);
    console.log(`${label}: OK (${JSON.stringify(r.rows[0])})`);
  } catch (e) {
    console.log(`${label}: FAILED - ${e.message?.slice(0, 100)}`);
  }
}

// Check app_role enum has admin
try {
  const r = await client.query("SELECT unnest(enum_range(NULL::app_role))::text as role");
  console.log("app_role values:", r.rows.map(row => row.role).join(", "));
} catch (e) {
  console.log("app_role check: FAILED -", e.message?.slice(0, 100));
}

client.release();
await client.query; // noop
process.exit(0);
