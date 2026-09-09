import { createClient } from "@supabase/supabase-js";
const url = "https://qnixnrlqzpwyffkdxifs.supabase.co";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const sb = createClient(url, serviceKey, { auth: { persistSession: false } });

// Use the PostgREST REST API to execute raw SQL via the /rest/v1/ endpoint
// Actually, we need to use the Supabase SQL API endpoint
// The simplest way: use the Supabase management API or just execute via a fetch to the SQL endpoint

// Try the Supabase /pg/query endpoint (available on some plans)
// Or use the database URL directly
const dbUrl = process.env.SUPABASE_DB_PASSWORD;
console.log("DB password present:", !!dbUrl);

// Let's try the Supabase REST API to run the SQL
const sql = `
ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS schools_read_own_or_super ON public.schools;
CREATE POLICY schools_read_own_or_super ON public.schools
  FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role = 'super_admin')
    OR EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.school_id = schools.id)
  );
`;

// Use the pg REST endpoint - some Supabase projects support /rest/v1/rpc
// Try using a different approach - create a temp function
const { data: funcData, error: funcErr } = await sb.rpc("exec", { query: sql }).eq("", "");
console.log("exec rpc:", funcErr?.message ?? "ok");

// Let's try another way - use the Supabase SQL API directly
const resp = await fetch(`${url}/rest/v1/rpc/exec_sql`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "apikey": serviceKey,
    "Authorization": `Bearer ${serviceKey}`,
  },
  body: JSON.stringify({ sql_text: sql }),
});
console.log("REST API:", resp.status, await resp.text().catch(() => ""));
