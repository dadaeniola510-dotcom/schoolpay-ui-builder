import pg from "pg";
const { Pool } = pg;
const projectRef = "qnixnrlqzpwyffkdxifs";
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

const regions = [
  "us-east-1", "us-west-1", "us-west-2",
  "eu-west-1", "eu-west-2", "eu-central-1",
  "ap-southeast-1", "ap-southeast-2", "ap-northeast-1",
  "ap-south-1", "sa-east-1", "ca-central-1",
];

for (const region of regions) {
  const host = `aws-0-${region}.pooler.supabase.com`;
  const pool = new Pool({
    host, port: 6543,
    user: `postgres.${projectRef}`,
    password: key,
    database: "postgres",
    connectionTimeoutMillis: 5000,
    ssl: { rejectUnauthorized: false },
  });
  try {
    const client = await pool.connect();
    console.log(`SUCCESS: ${host}`);
    const r = await client.query("SELECT current_database(), current_user");
    console.log("DB:", r.rows);
    client.release();
    await pool.end();
    process.exit(0);
  } catch (e) {
    const msg = e.message?.slice(0, 80);
    if (!msg.includes("ENOTFOUND") && !msg.includes("not found")) {
      console.log(`${region}: ${msg}`);
    }
  } finally {
    await pool.end().catch(() => {});
  }
}
console.log("No pooler connection found in any region");
