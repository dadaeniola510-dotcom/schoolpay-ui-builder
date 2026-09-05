/** One-off: list auth users (email + id + role) to locate test accounts. */
const url = process.env.SUPABASE_URL ?? "";
const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
const r = await fetch(`${apiUrl}/auth/v1/admin/users?per_page=200`, {
  headers: { Authorization: `Bearer ${key}`, apikey: key },
});
const j = await r.json();
console.log(`http_status=${r.status} api_url=${apiUrl} key_present=${key ? "yes" : "no"} error=${j.error ?? j.msg ?? "none"}`);
for (const u of j.users ?? []) {
  console.log(`${u.email ?? "(no email)"}  id=${u.id}  banned=${u.banned_at ? "yes" : "no"}  confirmed=${u.email_confirmed_at ? "yes" : "no"}`);
}
console.log(`total: ${(j.users ?? []).length}`);
