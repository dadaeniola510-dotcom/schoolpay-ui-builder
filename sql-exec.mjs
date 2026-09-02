const apiUrl = "https://qnixnrlqzpwyffkdxifs.supabase.co";
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

// Try the /pg/query endpoint
try {
  const res = await fetch(`${apiUrl}/pg/query`, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query: "SELECT 1 as test" }),
  });
  console.log("/pg/query status:", res.status);
  const text = await res.text();
  console.log("/pg/query response:", text.slice(0, 500));
} catch (e) {
  console.log("/pg/query error:", e.message);
}
