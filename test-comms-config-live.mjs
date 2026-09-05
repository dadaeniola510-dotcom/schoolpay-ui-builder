/**
 * Live end-to-end test of the comms-config server functions (the exact
 * functions the Communication Settings UI calls), authenticated as the
 * principal test account. Verifies for each channel (SMS / Email / WhatsApp):
 *   1. edit with blank secret -> stored secret preserved
 *   2. new secret -> stored secret replaced
 *   3. clear/disconnect -> stored secret removed
 * Storage is verified directly from the database after every call.
 */
const url = process.env.SUPABASE_URL ?? "";
const anon = process.env.SUPABASE_ANON_KEY ?? "";
const svc = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
const api = m ? `https://${m[1]}.supabase.co` : url;
const APP = "http://localhost:8080";

// 1. sign in as the principal test account
const tokRes = await fetch(`${api}/auth/v1/token?grant_type=password`, {
  method: "POST",
  headers: { apikey: anon, "Content-Type": "application/json" },
  body: JSON.stringify({ email: "principal-homepage-test@b44test.edu", password: "Test1234!" }),
});
const tok = await tokRes.json();
if (!tok.access_token) { console.log("LOGIN FAILED", JSON.stringify(tok).slice(0, 200)); process.exit(1); }
const userId = tok.user.id;

// 2. resolve the principal's school
const roles = await (await fetch(`${api}/rest/v1/user_roles?user_id=eq.${userId}&select=role,school_id`, {
  headers: { apikey: svc, Authorization: `Bearer ${svc}` },
})).json();
const role = roles[0]?.role;
const schoolId = roles[0]?.school_id;
if (!schoolId) { console.log("NO SCHOOL FOR USER"); process.exit(1); }
console.log(`logged in: role=${role} school=${schoolId}`);

// 3. call a server function over the dev server's real endpoint
const fnId = (exp) =>
  Buffer.from(JSON.stringify({ file: "/src/lib/communication-config.server.ts", export: exp }), "utf8").toString("base64url");
const call = async (exp, data) => {
  const r = await fetch(`${APP}/_serverFn/${fnId(exp)}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-tsr-serverFn": "true",
      Origin: APP,
      Referer: `${APP}/principal/communication-settings`,
      Authorization: `Bearer ${tok.access_token}`,
    },
    body: JSON.stringify({ data }),
  });
  const t = await r.text();
  if (r.status !== 200) return { status: r.status, ok: false, err: t.slice(0, 120) };
  return { status: 200, ok: t.includes('"ok":true'), err: t.includes('"ok":false') ? t.slice(0, 160) : null };
};
const db = async (table, col) => {
  const rows = await (await fetch(`${api}/rest/v1/${table}?school_id=eq.${schoolId}&select=${col}`, {
    headers: { apikey: svc, Authorization: `Bearer ${svc}` },
  })).json();
  return rows[0]?.[col] ?? null;
};

const KEY_A = "TESTKEY111AAA222";
const KEY_B = "TESTKEY999ZZZ888";

async function channel(name, { saveFn, clearFn, table, col, payloadA, payloadB, payloadBlank }) {
  const r1 = await call(saveFn, { schoolId, ...payloadA, [col === "smtp_password" ? "smtpPassword" : "apiKey"]: KEY_A });
  const db1 = await db(table, col);
  const r2 = await call(saveFn, { schoolId, ...payloadBlank }); // blank secret field
  const db2 = await db(table, col);
  const r3 = await call(saveFn, { schoolId, ...payloadB, [col === "smtp_password" ? "smtpPassword" : "apiKey"]: KEY_B });
  const db3 = await db(table, col);
  const r4 = await call(clearFn, { schoolId });
  const db4 = await db(table, col);
  console.log(`\n=== ${name} ===`);
  console.log(`1. save keyA:            call_ok=${r1.ok}${r1.err ? " ERR:" + r1.err : ""}  stored=${db1 === KEY_A ? "KEY_A" : db1}`);
  console.log(`2. edit, secret blank:   call_ok=${r2.ok}${r2.err ? " ERR:" + r2.err : ""}  stored=${db2 === KEY_A ? "KEY_A (PRESERVED)" : db2 === null ? "null (WIPED!)" : db2}`);
  console.log(`3. change secret:         call_ok=${r3.ok}${r3.err ? " ERR:" + r3.err : ""}  stored=${db3 === KEY_B ? "KEY_B (CHANGED)" : db3}`);
  console.log(`4. clear/disconnect:      call_ok=${r4.ok}${r4.err ? " ERR:" + r4.err : ""}  stored=${db4 === null ? "null (CLEARED)" : db4}`);
  return { name, saved: r1.ok && db1 === KEY_A, preserved: r2.ok && db2 === KEY_A, changed: r3.ok && db3 === KEY_B, cleared: r4.ok && db4 === null };
}

const results = [];
results.push(await channel("SMS", {
  saveFn: "saveSmsConfigServer", clearFn: "clearSmsConfigServer", table: "sms_config", col: "api_key",
  payloadA: { provider: "TestSMS", senderId: "SCHLPAY", baseUrl: "https://api.testsms.example" },
  payloadBlank: { provider: "TestSMS", apiKey: "", senderId: "SCHLPAY2", baseUrl: "https://api.testsms.example" },
  payloadB: { provider: "TestSMS", senderId: "SCHLPAY2", baseUrl: "https://api.testsms.example" },
}));
results.push(await channel("EMAIL", {
  saveFn: "saveEmailConfigServer", clearFn: "clearEmailConfigServer", table: "email_config", col: "smtp_password",
  payloadA: { provider: "TestSMTP", smtpHost: "smtp.test.example", smtpPort: 587, smtpUser: "user1", smtpPassword: "", fromAddress: "no-reply@test.example" },
  payloadBlank: { provider: "TestSMTP", smtpHost: "smtp.test.example", smtpPort: 587, smtpUser: "user2", smtpPassword: "", fromAddress: "no-reply@test.example" },
  payloadB: { provider: "TestSMTP", smtpHost: "smtp.test.example", smtpPort: 587, smtpUser: "user2", smtpPassword: "", fromAddress: "no-reply@test.example" },
}));
results.push(await channel("WHATSAPP", {
  saveFn: "saveWhatsappConfigServer", clearFn: "clearWhatsappConfigServer", table: "whatsapp_config", col: "api_key",
  payloadA: { provider: "meta_cloud", phoneId: "111111111111111", businessId: "222222222222222" },
  payloadBlank: { provider: "meta_cloud", apiKey: "", phoneId: "333333333333333", businessId: "222222222222222" },
  payloadB: { provider: "meta_cloud", phoneId: "333333333333333", businessId: "222222222222222" },
}));

console.log("\n=== SUMMARY ===");
for (const r of results) console.log(`${r.name}: saved=${r.saved} blankPreserved=${r.preserved} changed=${r.changed} cleared=${r.cleared}`);
