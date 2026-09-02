const projectRef = "qnixnrlqzpwyffkdxifs";
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

// Try management API
try {
  const res = await fetch(`https://api.supabase.com/v1/projects/${projectRef}/database/query`, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query: "SELECT 1 as test" }),
  });
  console.log("Management API status:", res.status);
  const text = await res.text();
  console.log("Management API response:", text.slice(0, 300));
} catch (e) {
  console.log("Management API error:", e.message);
}

// Try pg connection with service role key as password
import pg from "pg";
const { Pool } = pg;
const pool = new Pool({
  host: `db.${projectRef}.supabase.co`,
  port: 5432,
  user: "postgres",
  password: key,
  database: "postgres",
  connectionTimeoutMillis: 5000,
  ssl: { rejectUnauthorized: false },
});
try {
  const client = await pool.connect();
  const r = await client.query("SELECT 1 as test");
  console.log("PG connection works:", r.rows);
  client.release();
} catch (e) {
  console.log("PG connection error:", e.message?.slice(0, 200));
} finally {
  await pool.end();
}
