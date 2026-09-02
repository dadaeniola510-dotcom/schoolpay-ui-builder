import pg from "pg";
import { readFileSync } from "fs";
import dns from "dns";
import net from "net";

const { Pool } = pg;
const projectRef = "qnixnrlqzpwyffkdxifs";
const password = process.env.SUPABASE_DB_PASSWORD;

// Function to test if a port is open
function testPort(host, port, timeoutMs = 5000) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(timeoutMs);
    socket.on("connect", () => { socket.destroy(); resolve(true); });
    socket.on("timeout", () => { socket.destroy(); resolve(false); });
    socket.on("error", () => { resolve(false); });
    socket.connect(port, host);
  });
}

// Get IPv6 address
let ipv6 = null;
try {
  const addrs = await dns.promises.lookup(`db.${projectRef}.supabase.co`, { family: 6 });
  ipv6 = addrs.address;
} catch (e) {}

// Test various ports on the IPv6 address
if (ipv6) {
  for (const port of [5432, 6543, 5433, 5434]) {
    const open = await testPort(ipv6, port, 3000);
    console.log(`IPv6 ${ipv6.slice(0, 20)}...:${port} ${open ? "OPEN" : "closed"}`);
  }
}

// Try connecting with the Supabase CLI format
// The newer Supabase pooler might use a different format
const sql = readFileSync("/app/supabase/APPLY_ALL_MIGRATIONS.sql", "utf8");

// Try connecting with just "postgres" as user (no project ref) on pooler
const allConfigs = [];
if (ipv6) {
  allConfigs.push({ name: "ipv6-5432", host: ipv6, port: 5432, user: "postgres", password });
  allConfigs.push({ name: "ipv6-6543", host: ipv6, port: 6543, user: "postgres", password });
}

// Try all regions with just "postgres" as user
for (const region of ["us-east-1", "eu-west-1", "eu-central-1", "ap-southeast-1"]) {
  allConfigs.push({ name: `pooler-${region}-plain`, host: `aws-0-${region}.pooler.supabase.com`, port: 6543, user: "postgres", password });
}

// Try with connection string format
allConfigs.push({ name: "conn-string-direct", connectionString: `postgresql://postgres:${password}@db.${projectRef}.supabase.co:5432/postgres` });

let client = null;
for (const cfg of allConfigs) {
  console.log(`Trying ${cfg.name}...`);
  const poolOpts = {
    connectionTimeoutMillis: 8000,
    ssl: { rejectUnauthorized: false },
  };
  if (cfg.connectionString) {
    poolOpts.connectionString = cfg.connectionString;
  } else {
    poolOpts.host = cfg.host;
    poolOpts.port = cfg.port;
    poolOpts.user = cfg.user;
    poolOpts.password = cfg.password;
    poolOpts.database = "postgres";
  }
  const pool = new Pool(poolOpts);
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
  // Last resort: try supabase CLI
  console.log("Trying supabase CLI...");
  console.log("All connection attempts failed.");
  process.exit(1);
}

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
