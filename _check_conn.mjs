// Try to find the correct database host from the Supabase URL
const url = process.env.SUPABASE_URL || "";
console.log("SUPABASE_URL:", url);

// Extract project ref from various URL formats
const m1 = url.match(/https:\/\/([a-z0-9]+)\.supabase\.co/);
const m2 = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
console.log("Project ref (from .co):", m1?.[1]);
console.log("Project ref (from dashboard):", m2?.[1]);

// Try resolving the direct database host
import { dns } from "dns";
const ref = m1?.[1] || m2?.[1];
console.log("Using ref:", ref);

// Try fetch to check if the API URL works
const resp = await fetch(`${url}/rest/v1/`, {
  headers: { apikey: process.env.SUPABASE_ANON_KEY }
});
console.log("REST API status:", resp.status);
