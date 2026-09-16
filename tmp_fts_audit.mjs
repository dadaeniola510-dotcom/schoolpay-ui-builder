import { createClient } from "@supabase/supabase-js";
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const m = url?.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
const sb = createClient(apiUrl, key, { auth: { persistSession: false } });

// notes columns (explicit select)
const { data: nCols, error: nErr } = await sb.from("notes").select("id,school_id,class_id,subject_id,title,body,file_url,created_by,created_at").limit(1);
console.log("notes cols:", nCols !== null ? "all columns valid" : `ERR ${nErr?.message}`);

// Test PostgREST textSearch (fts) on homework — this reveals whether a tsvector index exists
const { data: fts, error: ftsErr } = await sb.from("homework").select("id,title").textSearch("title", "test", { type: "plain" }).limit(1);
console.log("homework title FTS:", ftsErr ? `ERR ${ftsErr.message}` : "OK/empty (fts index may exist)");

const { error: fts2 } = await sb.from("homework").select("id").textSearch("body", "test", { type: "plain" }).limit(1);
console.log("homework body FTS:", fts2 ? `ERR ${fts2.message}` : "OK");

// Test ilike (works without FTS index)
const { data: ilike, error: ilErr } = await sb.from("homework").select("id,title").ilike("title", "%test%").limit(1);
console.log("homework ilike:", ilErr ? `ERR ${ilErr.message}` : "OK");

// Check exam tables for lesson/content-like structure
const { data: ex, error: exErr } = await sb.from("exams").select("*").limit(1);
console.log("exams:", exErr ? `ERR ${exErr.message}` : (ex && ex[0] ? Object.keys(ex[0]).join(", ") : "empty"));

const { data: eq, error: eqErr } = await sb.from("exam_questions").select("*").limit(1);
console.log("exam_questions:", eqErr ? `ERR ${eqErr.message}` : (eq && eq[0] ? Object.keys(eq[0]).join(", ") : "empty"));
