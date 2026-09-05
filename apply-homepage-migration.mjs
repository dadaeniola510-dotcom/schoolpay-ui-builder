/**
 * Applies supabase/migrations/0003_school_homepage_settings.sql to the live
 * Supabase Postgres via the session pooler (tenant passed in the username —
 * bun's TLS does not send the SNI servername the aws-0 hosts need).
 *
 * Run inside the compose container:
 *   docker compose -f docker-compose.base44.yml exec -T web \
 *     sh -lc 'cd /app && bun apply-homepage-migration.mjs'
 */
import pg from "pg";
import { readFileSync } from "fs";

const { Pool } = pg;
const password = process.env.SUPABASE_DB_PASSWORD;
const sql = readFileSync(
  new URL("./supabase/migrations/0003_school_homepage_settings.sql", import.meta.url),
  "utf8",
);

const pool = new Pool({
  host: "aws-1-eu-west-1.pooler.supabase.com",
  port: 5432,
  user: "postgres.qnixnrlqzpwyffkdxifs",
  password,
  database: "postgres",
  connectionTimeoutMillis: 10000,
  ssl: { rejectUnauthorized: false },
});

const client = await pool.connect();
try {
  await client.query(sql);
  console.log("Migration 0003 applied.");

  const { rows } = await client.query(
    "SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='school_homepage_settings' ORDER BY ordinal_position",
  );
  console.log("school_homepage_settings columns:", rows.map((r) => r.column_name).join(", "));

  const b = await client.query("SELECT id, public FROM storage.buckets WHERE id='school-homepage-media'");
  console.log("bucket:", JSON.stringify(b.rows));
} finally {
  client.release();
  await pool.end();
}
