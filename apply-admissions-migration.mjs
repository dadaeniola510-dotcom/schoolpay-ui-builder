import { readFileSync } from "fs";
import tls from "tls";
import pg from "pg";

const projectRef = "qnixnrlqzpwyffkdxifs";
const password = process.env.SUPABASE_DB_PASSWORD;
const sql = readFileSync("/app/supabase/migrations/0005_admissions_applications.sql", "utf8");

// Patch tls.connect to always inject the SNI servername
const origTlsConnect = tls.connect;
let tlsCallCount = 0;
tls.connect = function (opts, ...rest) {
  tlsCallCount++;
  console.log(`tls.connect call #${tlsCallCount}: servername=${opts?.servername}, host=${opts?.host}, hasSocket=${!!opts?.socket}`);
  if (opts && typeof opts === "object") {
    opts.servername = `${projectRef}.supabase.co`;
  }
  return origTlsConnect.call(this, opts, ...rest);
};

const { Client } = pg;
const client = new Client({
  host: "aws-0-us-east-1.pooler.supabase.com",
  port: 6543,
  user: `postgres.${projectRef}`,
  password,
  database: "postgres",
  connectionTimeoutMillis: 10000,
  ssl: { rejectUnauthorized: false },
});

try {
  await client.connect();
  console.log("Postgres connected with injected SNI!");

  await client.query("BEGIN");
  await client.query(sql);
  await client.query("COMMIT");
  console.log("Migration applied successfully.");

  const { rows } = await client.query(
    "SELECT column_name FROM information_schema.columns WHERE table_name = 'admissions_applications' ORDER BY ordinal_position",
  );
  console.log("Columns:", rows.map((r) => r.column_name).join(", "));

  await client.end();
} catch (e) {
  console.error("Failed:", e.message?.slice(0, 300));
  try { await client.end(); } catch (_) {}
  process.exit(1);
}
