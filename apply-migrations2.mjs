import pg from "pg";
import { readFileSync } from "fs";
import dns from "dns";

const { Pool } = pg;
const projectRef = "qnixnrlqzpwyffkdxifs";
const password = process.env.SUPABASE_DB_PASSWORD;
const sql = readFileSync("/app/supabase/APPLY_ALL_MIGRATIONS.sql", "utf8");

// Resolve IPv6 address for the direct connection
let ipv6 = null;
try {
  const addrs = await dns.promises.lookup(`db.${projectRef}.supabase.co`, { family: 6 });
  ipv6 = addrs.address;
  console.log("Resolved IPv6:", ipv6);
} catch (e) {
  console.log("IPv6 lookup failed:", e.message);
}

// Also try IPv4
let ipv4 = null;
try {
  const addrs = await dns.promises.lookup(`db.${projectRef}.supabase.co`, { family: 4 });
  ipv4 = addrs.address;
  console.log("Resolved IPv4:", ipv4);
} catch (e) {
  console.log("IPv4 lookup failed:", e.message);
}

// Also try resolving the pooler hostname
for (const region of ["us-east-1", "us-west-1", "us-west-2", "eu-west-1", "eu-west-2", "eu-central-1", "eu-central-2", "ap-southeast-1", "ap-northeast-1", "ap-south-1"]) {
  const host = `aws-0-${region}.pooler.supabase.com`;
  try {
    const addrs = await dns.promises.lookup(host, { family: 4 });
    console.log(`Pooler ${region}: ${addrs.address}`);
  } catch (e) {
    // skip
  }
}

// Try connecting using the IPv6 address directly
const configs = [];
if (ipv6) {
  configs.push({ name: "direct-ipv6-addr", host: ipv6, port: 5432, user: "postgres", password });
}
if (ipv4) {
  configs.push({ name: "direct-ipv4-addr", host: ipv4, port: 5432, user: "postgres", password });
}
// Try pooler with all resolvable regions
for (const region of ["us-east-1", "eu-west-1", "eu-central-1", "ap-southeast-1"]) {
  configs.push({ name: `pooler-${region}`, host: `aws-0-${region}.pooler.supabase.com`, port: 6543, user: `postgres.${projectRef}`, password });
  // Also try session mode (port 5432)
  configs.push({ name: `pooler-${region}-sess`, host: `aws-0-${region}.pooler.supabase.com`, port: 5432, user: `postgres.${projectRef}`, password });
}

let client = null;
for (const cfg of configs) {
  console.log(`Trying ${cfg.name} (${cfg.host}:${cfg.port})...`);
  const pool = new Pool({
    host: cfg.host, port: cfg.port, user: cfg.user, password: cfg.password,
    database: "postgres", connectionTimeoutMillis: 8000, ssl: { rejectUnauthorized: false },
  });
  try {
    client = await pool.connect();
    console.log(`Connected via ${cfg.name}!`);
    break;
  } catch (e) {
    console.log(`  failed: ${e.message?.slice(0, 120)}`);
    await pool.end().catch(() => {});
  }
}

if (!client) {
  console.error("Could not connect to the database.");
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
  ["schools.paystack_subaccount_code", "SELECT paystack_subaccount_code FROM schools LIMIT 1"],
  ["subscriptions.trial_start", "SELECT trial_start FROM subscriptions LIMIT 1"],
  ["payments.payment_type", "SELECT payment_type FROM payments LIMIT 1"],
  ["sms_config", "SELECT count(*) as c FROM sms_config"],
  ["subscription_events", "SELECT count(*) as c FROM subscription_events"],
  ["reminder_log", "SELECT count(*) as c FROM reminder_log"],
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
} catch (e) {
  console.log("app_role check:", e.message?.slice(0, 100));
}

client.release();
process.exit(0);
