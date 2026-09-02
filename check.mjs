import { createClient } from "@supabase/supabase-js";
const url = process.env.SUPABASE_URL || "";
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
const sb = createClient(apiUrl, key, { auth: { persistSession: false } });

const { data: ts, error: tsErr } = await sb.from("teacher_subjects").select("*").limit(3);
console.log("teacher_subjects:", tsErr ? `ERROR: ${tsErr.message}` : `${ts?.length ?? 0} rows`);

const { data: sch, error: schErr } = await sb.from("schools").select("id,name,plan,status,principal_fee_access,paystack_subaccount_code,settlement_bank,account_number,account_name,paystack_connected").limit(10);
console.log("schools:", schErr ? `ERROR: ${schErr.message}` : JSON.stringify(sch?.map(s => ({name: s.name, plan: s.plan, status: s.status, fee_access: s.principal_fee_access, subaccount: s.paystack_subaccount_code})), null, 2));

const { data: subs, error: subsErr } = await sb.from("subscriptions").select("*").limit(5);
console.log("subscriptions:", subsErr ? `ERROR: ${subsErr.message}` : `${subs?.length ?? 0} rows, keys: ${subs?.[0] ? Object.keys(subs[0]).join(",") : "none"}`);

const { data: pays, error: paysErr } = await sb.from("payments").select("*").limit(3);
console.log("payments:", paysErr ? `ERROR: ${paysErr.message}` : `${pays?.length ?? 0} rows, keys: ${pays?.[0] ? Object.keys(pays[0]).join(",") : "none"}`);

for (const t of ["sms_config", "email_config", "whatsapp_config", "reminder_log", "subscription_events"]) {
  const { data, error } = await sb.from(t).select("*").limit(1);
  console.log(`${t}:`, error ? `ERROR: ${error.message}` : `${data?.length ?? 0} rows`);
}

const { data: roles, error: rolesErr } = await sb.from("user_roles").select("role").limit(20);
const uniqueRoles = [...new Set(roles?.map(r => r.role) || [])];
console.log("user_roles enum values seen:", uniqueRoles.join(", "));
