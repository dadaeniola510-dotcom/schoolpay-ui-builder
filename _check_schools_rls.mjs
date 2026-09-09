import { createClient } from "@supabase/supabase-js";
const url = "https://qnixnrlqzpwyffkdxifs.supabase.co";
const anonKey = process.env.SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

// Check with anon key (no auth at all) — can it read schools?
const sbAnon = createClient(url, anonKey, { auth: { persistSession: false } });
const { data: anonSchools, error: anonErr } = await sbAnon.from("schools").select("id, name");
console.log("Anon (no auth) can read schools:", anonSchools?.length, "error:", anonErr?.message ?? "none");

// Check what columns are in schools
const svc = createClient(url, serviceKey, { auth: { persistSession: false } });
const { data: cols } = await svc.from("schools").select("*").limit(1);
console.log("Schools columns:", Object.keys(cols?.[0] ?? {}));
