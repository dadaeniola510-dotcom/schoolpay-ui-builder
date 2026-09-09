import pg from "pg";
const { Client } = pg;
const password = process.env.SUPABASE_DB_PASSWORD;
const ref = "qnixnrlqzpwyffkdxifs";

// Try aws-1, aws-2 prefixes as well
const prefixes = ["aws-0", "aws-1"];
const regions = ["us-east-1", "eu-west-1", "eu-central-1"];

for (const prefix of prefixes) {
  for (const region of regions) {
    const host = `${prefix}-${region}.pooler.supabase.com`;
    try {
      const c = new Client({
        host, port: 6543, user: `postgres.${ref}`, password, database: "postgres",
        connectionTimeoutMillis: 5000, ssl: { rejectUnauthorized: false },
      });
      await c.connect();
      console.log(`✅ Connected via ${host}!`);
      await c.end();
      process.exit(0);
    } catch (e) {
      console.log(`  ${host}: ${e.message?.slice(0, 80)}`);
    }
  }
}
console.log("All pooler attempts failed");
