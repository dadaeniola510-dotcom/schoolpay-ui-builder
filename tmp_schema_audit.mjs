import { createClient } from "@supabase/supabase-js";
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const m = url?.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
const sb = createClient(apiUrl, key, { auth: { persistSession: false } });

// Use the REST data API via rpc-free approach: query information_schema through a helper.
// Supabase doesn't expose information_schema via REST, so query each table for one row to see columns.
const tables = ["notes","homework","shared_library_files","past_questions","subjects","classes","pupils","announcements"];
for (const t of tables) {
  const { data, error } = await sb.from(t).select("*").limit(1);
  if (error) { console.log(`${t}: ERROR ${error.message}`); continue; }
  const cols = data && data[0] ? Object.keys(data[0]) : ["(empty — no rows)"];
  console.log(`${t}: ${cols.join(", ")}`);
}

// Check if any full-text search / vector columns or indexes exist
// Try searching pg by inserting into a throwaway check via supabase functions
console.log("\n--- checking for tsvector/vector columns ---");
const fts = await sb.rpc("to_jsonb", { x: 1 }).catch(()=>({error:{message:"no rpc"}}));
console.log("rpc test:", JSON.stringify(fts.error?.message ?? "ok").slice(0,80));
