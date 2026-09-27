import { readFileSync } from "fs";
import pg from "pg";
const { Pool } = pg;

const ref = "qnixnrlqzpwyffkdxifs";
const pool = new Pool({
  host: "aws-0-eu-central-1.pooler.supabase.com",
  port: 6543,
  database: "postgres",
  user: `postgres.${ref}`,
  password: process.env.SUPABASE_DB_PASSWORD,
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 10000,
});

const sql = readFileSync("/app/supabase/migrations/0029_exam_campus_rls.sql", "utf8");

try {
  const client = await pool.connect();
  console.log("Connected!");
  await client.query("BEGIN");
  await client.query(sql);
  await client.query("COMMIT");
  console.log("Migration applied successfully!");
  client.release();
} catch (err) {
  console.error("Failed:", err.message);
  try { await pool.query("ROLLBACK"); } catch {}
  process.exit(1);
} finally {
  await pool.end();
}
