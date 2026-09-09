import pg from "pg";
const { Client } = pg;
const password = process.env.SUPABASE_DB_PASSWORD;
const ref = "qnixnrlqzpwyffkdxifs";

const c = new Client({
  host: "aws-1-eu-west-1.pooler.supabase.com",
  port: 6543, user: `postgres.${ref}`, password, database: "postgres",
  connectionTimeoutMillis: 10000, ssl: { rejectUnauthorized: false },
});

await c.connect();
await c.query("DROP POLICY IF EXISTS anon_read_active_schools ON public.schools;");
console.log("✅ Dropped anon_read_active_schools policy");

const p = await c.query("SELECT policyname, cmd FROM pg_policies WHERE tablename = 'schools' AND schemaname = 'public'");
console.log("Final policies:", p.rows.map(r => `${r.policyname} (${r.cmd})`));

await c.end();
process.exit(0);
