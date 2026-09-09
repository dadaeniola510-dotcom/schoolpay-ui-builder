import pg from "pg";
const { Client } = pg;

const projectRef = "qnixnrlqzpwyffkdxifs";
const password = process.env.SUPABASE_DB_PASSWORD;

// Try connection string format
const connStr = `postgresql://postgres.${projectRef}:${encodeURIComponent(password)}@aws-0-us-east-1.pooler.supabase.com:6543/postgres`;
console.log("Trying connection string...");
try {
  const c = new Client({ connectionString: connStr, ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 10000 });
  await c.connect();
  console.log("✅ Connected!");
  const r = await c.query("SELECT 1 as test");
  console.log("Query result:", r.rows);
  await c.end();
} catch (e) {
  console.log("❌ Error:", e.code, e.message?.slice(0, 200));
}

// Also try direct host with project ref in user
console.log("\nTrying Pool with user=postgres.ref...");
const { Pool } = pg;
const pool = new Pool({
  host: "aws-0-us-east-1.pooler.supabase.com",
  port: 6543,
  user: `postgres.${projectRef}`,
  password,
  database: "postgres",
  connectionTimeoutMillis: 10000,
  ssl: { rejectUnauthorized: false },
});
try {
  const c = await pool.connect();
  console.log("✅ Connected via pool!");
  const r = await c.query("SELECT 1 as test");
  console.log("Query result:", r.rows);
  c.release();
} catch (e) {
  console.log("❌ Error:", e.code, e.message?.slice(0, 200));
}
await pool.end().catch(() => {});
