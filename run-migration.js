/**
 * Applies a SQL migration file to the live Supabase Postgres database.
 * Uses the pg (node-postgres) library for direct DDL execution.
 */
const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");

const url = process.env.SUPABASE_URL || "";
const dbPass = process.env.SUPABASE_DB_PASSWORD || "";
const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
const projectRef = m ? m[1] : "";

if (!projectRef) {
  console.error("Could not extract project ref from SUPABASE_URL");
  process.exit(1);
}

const pool = new Pool({
  host: "db." + projectRef + ".supabase.co",
  port: 5432,
  database: "postgres",
  user: "postgres",
  password: dbPass,
  ssl: { rejectUnauthorized: false },
});

async function main() {
  const sqlFile = process.argv[2];
  if (!sqlFile) {
    console.error("Usage: node run-migration.js <sql-file>");
    process.exit(1);
  }

  const sql = fs.readFileSync(path.resolve(sqlFile), "utf8");
  console.log("Applying migration:", sqlFile);
  console.log("SQL length:", sql.length, "chars");

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(sql);
    await client.query("COMMIT");
    console.log("Migration applied successfully!");
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Migration failed:", err.message);
    process.exit(1);
  } finally {
    client.release();
  }

  await pool.end();
}

main();
