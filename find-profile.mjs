/** One-off: find a profile row by email via PostgREST (service role). */
const url = process.env.SUPABASE_URL ?? "";
const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
const email = process.argv[2];
const r = await fetch(
  `${apiUrl}/rest/v1/profiles?email=eq.${encodeURIComponent(email)}&select=*`,
  { headers: { Authorization: `Bearer ${key}`, apikey: key } },
);
const rows = await r.json();
console.log(`http_status=${r.status} matches=${rows.length}`);
for (const p of rows) console.log(JSON.stringify(p));
