import { createClient } from "@supabase/supabase-js";
const url = "https://qnixnrlqzpwyffkdxifs.supabase.co";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const sb = createClient(url, serviceKey, { auth: { persistSession: false } });

const fs = await import("fs");
const sql = fs.readFileSync("./supabase/migrations/0009_schools_rls.sql", "utf-8");

// Execute via rpc
const { data, error } = await sb.rpc("exec_sql", { sql_text: sql });
if (error) {
  // Try splitting into statements
  console.log("RPC failed, trying individual statements...");
  const statements = sql.split(";").map(s => s.trim()).filter(s => s && !s.startsWith("--"));
  for (const stmt of statements) {
    const { error: e2 } = await sb.rpc("exec_sql", { sql_text: stmt + ";" });
    if (e2) console.log("  Statement error:", e2.message);
  }
} else {
  console.log("✅ Migration applied");
}

// Verify
const { data: check } = await sb.from("pg_tables").select("rowsecurity").eq("tablename", "schools").eq("schemaname", "public").maybeSingle();
console.log("RLS enabled on schools:", check?.rowsecurity);
