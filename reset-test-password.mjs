/** One-off: reset a test account's password by auth user id (admin API). */
const url = process.env.SUPABASE_URL ?? "";
const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
const [userId, newPw] = process.argv.slice(2);
const r = await fetch(`${apiUrl}/auth/v1/admin/users/${userId}`, {
  method: "PUT",
  headers: {
    Authorization: `Bearer ${key}`,
    apikey: key,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ password: newPw, email_confirm: true }),
});
const body = await r.text();
console.log(`http_status=${r.status}`);
console.log(body.includes("error") ? body.slice(0, 300) : "RESET OK");
