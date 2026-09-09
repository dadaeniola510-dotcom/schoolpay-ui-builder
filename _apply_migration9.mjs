import pg from "pg";
import { readFileSync } from "fs";
const { Client } = pg;

const password = process.env.SUPABASE_DB_PASSWORD;
const ref = "qnixnrlqzpwyffkdxifs";

const sql = readFileSync("/app/supabase/migrations/0009_schools_rls.sql", "utf-8")
  .split(";").map(s => s.trim()).filter(s => s && !s.startsWith("--")).map(s => s + ";");

const c = new Client({
  host: "aws-1-eu-west-1.pooler.supabase.com",
  port: 6543,
  user: `postgres.${ref}`,
  password,
  database: "postgres",
  connectionTimeoutMillis: 10000,
  ssl: { rejectUnauthorized: false },
});

await c.connect();
console.log("✅ Connected to database!");

for (const stmt of sql) {
  try { await c.query(stmt); console.log("  ✅", stmt.slice(0, 80).replace(/\n/g, " ")); }
  catch (e) { console.log("  ⚠️", e.message.slice(0, 150)); }
}

const r = await c.query("SELECT rowsecurity FROM pg_tables WHERE tablename = 'schools' AND schemaname = 'public'");
console.log("RLS enabled on schools:", r.rows[0]?.rowsecurity);

const p = await c.query("SELECT policyname, cmd, qual FROM pg_policies WHERE tablename = 'schools'");
console.log("Policies on schools:", p.rows.map(r => `${r.policyname} (${r.cmd})`));

await c.end();
process.exit(0);
