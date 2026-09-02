import pg from "pg";
import { readFileSync } from "fs";
const { Pool } = pg;
const projectRef = "qnixnrlqzpwyffkdxifs";
const password = process.env.SUPABASE_DB_PASSWORD;
const sql = readFileSync("/app/supabase/APPLY_ALL_MIGRATIONS.sql", "utf8");

// Try with SNI servername for tenant identification
const regions = ["us-east-1", "us-west-1", "us-west-2", "eu-west-1", "eu-west-2", "eu-central-1", "eu-central-2", "ap-southeast-1", "ap-northeast-1", "ap-south-1", "sa-east-1", "ca-central-1", "af-south-1"];

let client = null;
for (const region of regions) {
  const host = `aws-0-${region}.pooler.supabase.com`;
  console.log(`Trying ${region} with SNI...`);
  const pool = new Pool({
    host,
    port: 6543,
    user: "postgres",
    password,
    database: "postgres",
    connectionTimeoutMillis: 5000,
    ssl: { rejectUnauthorized: false, servername: `${projectRef}.supabase.co` },
  });
  try {
    client = await pool.connect();
    console.log(`Connected via ${region} with SNI!`);
    break;
  } catch (e) {
    const msg = e.message?.slice(0, 100);
    if (!msg.includes("ENOTFOUND") && !msg.includes("ETIMEDOUT")) {
      console.log(`  ${msg}`);
    }
    await pool.end().catch(() => {});
  }
}

if (!client) {
  // Try session mode (port 5432) with SNI
  for (const region of ["us-east-1", "eu-west-1", "eu-central-1"]) {
    const host = `aws-0-${region}.pooler.supabase.com`;
    console.log(`Trying ${region} session mode with SNI...`);
    const pool = new Pool({
      host,
      port: 5432,
      user: "postgres",
      password,
      database: "postgres",
      connectionTimeoutMillis: 5000,
      ssl: { rejectUnauthorized: false, servername: `${projectRef}.supabase.co` },
    });
    try {
      client = await pool.connect();
      console.log(`Connected via ${region} session mode!`);
      break;
    } catch (e) {
      console.log(`  ${e.message?.slice(0, 100)}`);
      await pool.end().catch(() => {});
    }
  }
}

if (!client) {
  console.error("Could not connect. Trying psql...");
  process.exit(1);
}

// Apply migrations
console.log("Applying migrations...");
const statements = sql.split(";").map(s => s.trim()).filter(s => s && !s.startsWith("--") && s.length > 5);
let success = 0, failed = 0;
for (const stmt of statements) {
  try {
    await client.query(stmt);
    success++;
  } catch (err) {
    const msg = err.message?.slice(0, 150);
    if (msg.includes("already exists") || msg.includes("duplicate") || msg.includes("already")) {
      success++;
    } else {
      failed++;
      console.log(`  FAILED: ${msg}`);
    }
  }
}
console.log(`${success} succeeded, ${failed} failed`);

// Verify
console.log("\n--- Verification ---");
for (const [label, query] of [
  ["teacher_subjects", "SELECT count(*) as c FROM teacher_subjects"],
  ["schools.principal_fee_access", "SELECT principal_fee_access FROM schools LIMIT 1"],
  ["subscriptions.trial_start", "SELECT trial_start FROM subscriptions LIMIT 1"],
  ["payments.payment_type", "SELECT payment_type FROM payments LIMIT 1"],
  ["sms_config", "SELECT count(*) as c FROM sms_config"],
  ["subscription_events", "SELECT count(*) as c FROM subscription_events"],
  ["fee_overrides", "SELECT count(*) as c FROM fee_overrides"],
]) {
  try {
    const r = await client.query(query);
    console.log(`${label}: OK (${JSON.stringify(r.rows[0])})`);
  } catch (e) {
    console.log(`${label}: FAILED - ${e.message?.slice(0, 100)}`);
  }
}
try {
  const r = await client.query("SELECT unnest(enum_range(NULL::app_role))::text as role");
  console.log("app_role values:", r.rows.map(row => row.role).join(", "));
} catch (e) { console.log("app_role:", e.message?.slice(0, 80)); }

client.release();
process.exit(0);
