import { createClient } from "@supabase/supabase-js";
const apiUrl = "https://qnixnrlqzpwyffkdxifs.supabase.co";
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const sb = createClient(apiUrl, key, { auth: { persistSession: false } });

// List available RPC functions by querying pg_proc
const { data, error } = await sb.rpc("pg_get_functiondef", { oid: 1 }).maybeSingle();
console.log("pg_get_functiondef:", error?.message?.slice(0, 100));

// Try to call pg_typeof (built-in)
const { data: d2, error: e2 } = await sb.rpc("pg_typeof", { anyelement: 1 }).maybeSingle();
console.log("pg_typeof:", e2?.message?.slice(0, 100));

// Check if supabase_functions table exists
const { data: d3, error: e3 } = await sb.from("pg_proc").select("proname").limit(5);
console.log("pg_proc:", e3?.message?.slice(0, 100));

// Try accessing information_schema
const { data: d4, error: e4 } = await sb.from("information_schema.routines").select("routine_name").limit(5);
console.log("info_schema:", e4?.message?.slice(0, 100));
