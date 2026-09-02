const projectRef = "qnixnrlqzpwyffkdxifs";
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

// Check if DATABASE_URL exists
console.log("DATABASE_URL:", process.env.DATABASE_URL ? "exists" : "missing");
console.log("SUPABASE_DB_URL:", process.env.SUPABASE_DB_URL ? "exists" : "missing");
console.log("POSTGRES_URL:", process.env.POSTGRES_URL ? "exists" : "missing");
console.log("DB_PASSWORD:", process.env.DB_PASSWORD ? "exists" : "missing");

// Try pooler connection with project ref as password (common default)
import pg from "pg";
const { Pool } = pg;

const hosts = [
  `aws-0-us-east-1.pooler.supabase.com`,
  `aws-0-eu-west-1.pooler.supabase.com`,
  `aws-0-ap-southeast-1.pooler.supabase.com`,
];

for (const host of hosts) {
  const pool = new Pool({
    host,
    port: 6543,
    user: `postgres.${projectRef}`,
    password: key,
    database: "postgres",
    connectionTimeoutMillis: 5000,
    ssl: { rejectUnauthorized: false },
  });
  try {
    const client = await pool.connect();
    const r = await client.query("SELECT 1 as test");
    console.log(`Connected via ${host}!`, r.rows);
    client.release();
    await pool.end();
    break;
  } catch (e) {
    console.log(`${host}:`, e.message?.slice(0, 150));
  } finally {
    await pool.end();
  }
}
