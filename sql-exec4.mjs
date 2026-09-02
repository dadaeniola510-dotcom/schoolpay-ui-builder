const apiUrl = "https://qnixnrlqzpwyffkdxifs.supabase.co";
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

// Try common SQL execution RPC functions
for (const fn of ["exec_sql", "pg_query", "run_sql", "query", "execute_sql"]) {
  try {
    const res = await fetch(`${apiUrl}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${key}`,
        "Content-Type": "application/json",
        "apikey": key,
      },
      body: JSON.stringify({ query: "SELECT 1 as test" }),
    });
    const text = await res.text();
    console.log(`${fn}: ${res.status} - ${text.slice(0, 150)}`);
  } catch (e) {
    console.log(`${fn}: ${e.message}`);
  }
}
