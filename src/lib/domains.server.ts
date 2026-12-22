/**
 * School custom domains.
 *
 * Every school already has a free address: {slug}.schoolpaylite.com.ng.
 * A school that owns a domain can connect it: we add it to our Vercel project
 * through Vercel's API, the school adds the DNS records at the place where it
 * bought the domain, and Vercel issues the SSL certificate automatically.
 * When a visitor opens the domain, the home page resolves the school from the
 * host name and shows its homepage directly (no redirect).
 *
 * Server env (never sent to the browser):
 *   VERCEL_API_TOKEN, VERCEL_PROJECT_ID, VERCEL_TEAM_ID (optional)
 * Without them, connecting a domain is recorded and our team finishes it by hand.
 */
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

import { requireAuth } from "./auth-guard.server";
import { sendSimpleEmail } from "./simple-email.server";
import { getSchoolPublicUrl } from "./url";

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  return createClient(m ? `https://${m[1]}.supabase.co` : url, key, { auth: { persistSession: false } });
}

type Result<T> = ({ ok: true } & T) | { ok: false; error: string };

export type DnsRecord = { type: "A" | "CNAME" | "TXT"; host: string; value: string; note?: string };
export type DomainInfo = {
  slug: string | null;
  freeUrl: string | null;
  domain: string | null;
  status: "none" | "pending" | "active";
  records: DnsRecord[];
  automatic: boolean;
  /** Set when this kind of domain cannot be verified (shown to the owner in plain words). */
  problem?: string;
};

const SUPPORT_EMAIL = process.env["SUPPORT_EMAIL"] ?? "avenixlabsadmin@gmail.com";
const DOMAIN_RE = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;

function vercelConfig() {
  const token = (process.env["VERCEL_API_TOKEN"] ?? "").trim();
  const project = (process.env["VERCEL_PROJECT_ID"] ?? "").trim();
  const team = (process.env["VERCEL_TEAM_ID"] ?? "").trim();
  return token && project ? { token, project, team } : null;
}

async function vercel(path: string, init: RequestInit = {}) {
  const cfg = vercelConfig();
  if (!cfg) throw new Error("not-configured");
  const sep = path.includes("?") ? "&" : "?";
  const url = `https://api.vercel.com${path}${cfg.team ? `${sep}teamId=${encodeURIComponent(cfg.team)}` : ""}`;
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body: body as any };
}

/** A name like example.com or example.com.ng is an "apex" domain. */
function isApex(domain: string): boolean {
  const parts = domain.toLowerCase().split(".");
  if (parts.length <= 2) return true;
  // Two-part endings that behave like a .com: the name just before them is the
  // real domain (kingdavid.com.ng, kingdavid.qd.je, kingdavid.co.uk ...).
  const twoPartEnding = parts.slice(-2).join(".");
  const endings = new Set([
    "com.ng", "org.ng", "net.ng", "edu.ng", "gov.ng", "sch.ng", "name.ng",
    "qd.je", "us.kg", "xx.kg", "dpdns.org", "co.uk", "org.uk", "com.gh", "edu.gh",
    "co.za", "org.za", "co.ke", "or.ke", "ac.ke", "com.au", "co.in",
  ]);
  return parts.length === 3 && endings.has(twoPartEnding);
}

function recordsFor(domain: string, verification: any[] | undefined): DnsRecord[] {
  const out: DnsRecord[] = [];
  if (isApex(domain)) {
    out.push({ type: "A", host: "@", value: "76.76.21.21", note: "Points your domain to SchoolPay Lite" });
  } else {
    const sub = domain.split(".")[0]!;
    out.push({ type: "CNAME", host: sub, value: "cname.vercel-dns.com", note: "Points your domain to SchoolPay Lite" });
  }
  for (const v of verification ?? []) {
    if (v?.type === "TXT") {
      // Registrars want the name relative to your own domain, which is always _vercel.
      const host = "_vercel";
      out.push({ type: "TXT", host, value: String(v.value), note: "Proves the domain is yours" });
    }
  }
  return out;
}

async function schoolCtx() {
  const auth = await requireAuth();
  if (!auth.ok) return { ok: false as const, error: auth.error };
  const u = auth.user;
  if (!u.schoolId || !["owner", "principal"].includes(u.role)) {
    return { ok: false as const, error: "Only the owner or principal can manage the website address." };
  }
  if (u.role === "principal" && u.campusId) {
    return { ok: false as const, error: "Only the owner or the school-wide principal can manage the website address." };
  }
  return { ok: true as const, schoolId: u.schoolId, sb: svcClient() };
}

async function loadInfo(sb: ReturnType<typeof svcClient>, schoolId: string): Promise<DomainInfo> {
  const { data: s } = await sb.from("schools").select("slug,custom_domain,custom_domain_status").eq("id", schoolId).maybeSingle();
  const domain = (s as any)?.custom_domain || null;
  const status = ((s as any)?.custom_domain_status ?? "none") as DomainInfo["status"];
  let records: DnsRecord[] = [];
  let problem: string | undefined;
  if (domain && status !== "active") {
    let verification: any[] | undefined;
    let apexName: string | undefined;
    let verified = false;
    if (vercelConfig()) {
      try {
        const r = await vercel(`/v9/projects/${vercelConfig()!.project}/domains/${encodeURIComponent(domain)}`);
        verification = r.body?.verification;
        apexName = r.body?.apexName;
        verified = r.body?.verified === true;
      } catch {
        /* show base records */
      }
    }
    records = recordsFor(domain, verification);
    if (!verified && verification?.length && apexName && apexName !== domain && isApex(domain)) {
      problem =
        `Our hosting treats "${apexName}" as the main domain, and you do not control it, so it cannot prove that ${domain} is yours. ` +
        "Free domain names (like .qd.je, .us.kg or .dpdns.org) often cannot be used. Please use a domain you bought, such as a .com or .com.ng, or keep using your free SchoolPay Lite address.";
    }
  }
  const slug = (s as any)?.slug ?? null;
  return { slug, freeUrl: slug ? getSchoolPublicUrl(slug) : null, domain, status: domain ? status : "none", records, automatic: !!vercelConfig(), problem };
}

export const getDomainInfoServer = createServerFn({ method: "GET" }).handler(async (): Promise<Result<{ info: DomainInfo }>> => {
  const c = await schoolCtx();
  if (!c.ok) return c;
  return { ok: true, info: await loadInfo(c.sb, c.schoolId) };
});

export const connectDomainServer = createServerFn({ method: "POST" })
  .validator((input: { domain: string }) => input)
  .handler(async ({ data }): Promise<Result<{ info: DomainInfo }>> => {
    const c = await schoolCtx();
    if (!c.ok) return c;
    const domain = data.domain.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    if (!DOMAIN_RE.test(domain)) return { ok: false, error: "That does not look like a domain. Example: kingdavidschools.com.ng" };
    const ours = (process.env["APP_URL"] ?? "").replace(/^https?:\/\//, "").replace(/\/.*$/, "").toLowerCase();
    const base = ours.replace(/^www\./, "");
    if (domain.endsWith("vercel.app") || (base && (domain === base || domain.endsWith(`.${base}`)))) {
      return { ok: false, error: "Use a domain that belongs to your school, not a SchoolPay Lite address." };
    }
    const { data: taken } = await c.sb.from("schools").select("id").ilike("custom_domain", domain).neq("id", c.schoolId).limit(1);
    if (taken?.length) return { ok: false, error: "This domain is already connected to another school." };

    if (vercelConfig()) {
      try {
        const r = await vercel(`/v10/projects/${vercelConfig()!.project}/domains`, { method: "POST", body: JSON.stringify({ name: domain }) });
        if (r.status >= 400 && r.body?.error?.code !== "domain_already_in_project") {
          const code = String(r.body?.error?.code ?? "");
          if (code === "domain_already_in_use" || r.status === 409) {
            return { ok: false, error: "This domain is already used on another hosting account. Contact us and we will help." };
          }
          console.error("[domains] vercel add failed", r.status, code);
          return { ok: false, error: "We could not connect that domain right now. Please try again, or contact us." };
        }
      } catch (e) {
        console.error("[domains] vercel error", e);
        return { ok: false, error: "We could not reach the domain service. Please try again in a minute." };
      }
    }

    const { error } = await c.sb.from("schools").update({ custom_domain: domain, custom_domain_status: "pending" }).eq("id", c.schoolId);
    if (error) return { ok: false, error: "Could not save the domain." };

    if (!vercelConfig()) {
      await sendSimpleEmail({
        to: SUPPORT_EMAIL,
        subject: `Connect domain: ${domain}`,
        text: `A school asked to connect ${domain} (school id ${c.schoolId}). Add it in Vercel and tell them the DNS records.`,
        html: `<p>A school asked to connect <b>${domain}</b> (school id ${c.schoolId}). Add it in Vercel and tell them the DNS records.</p>`,
      });
    }
    return { ok: true, info: await loadInfo(c.sb, c.schoolId) };
  });

/** Asks Vercel whether the DNS records are in place; activates the domain when they are. */
export const checkDomainServer = createServerFn({ method: "POST" }).handler(
  async (): Promise<Result<{ info: DomainInfo; message: string }>> => {
    const c = await schoolCtx();
    if (!c.ok) return c;
    const info = await loadInfo(c.sb, c.schoolId);
    if (!info.domain) return { ok: false, error: "No domain connected yet." };
    if (!vercelConfig()) return { ok: true, info, message: "Our team will confirm your domain and let you know when it is live." };
    try {
      const project = vercelConfig()!.project;
      await vercel(`/v9/projects/${project}/domains/${encodeURIComponent(info.domain)}/verify`, { method: "POST" });
      const [cfg, dom] = await Promise.all([
        vercel(`/v6/domains/${encodeURIComponent(info.domain)}/config`),
        vercel(`/v9/projects/${project}/domains/${encodeURIComponent(info.domain)}`),
      ]);
      const live = cfg.body?.misconfigured === false && dom.body?.verified === true;
      if (live) {
        await c.sb.from("schools").update({ custom_domain_status: "active" }).eq("id", c.schoolId);
        return { ok: true, info: await loadInfo(c.sb, c.schoolId), message: "Your domain is live." };
      }
      return { ok: true, info, message: "Not ready yet. DNS changes can take from a few minutes up to a few hours. Check again soon." };
    } catch (e) {
      console.error("[domains] check error", e);
      return { ok: false, error: "Could not check the domain right now. Please try again." };
    }
  },
);

export const removeDomainServer = createServerFn({ method: "POST" }).handler(async (): Promise<Result<{ info: DomainInfo }>> => {
  const c = await schoolCtx();
  if (!c.ok) return c;
  const info = await loadInfo(c.sb, c.schoolId);
  if (info.domain && vercelConfig()) {
    try {
      await vercel(`/v9/projects/${vercelConfig()!.project}/domains/${encodeURIComponent(info.domain)}`, { method: "DELETE" });
    } catch {
      /* still clear it on our side */
    }
  }
  await c.sb.from("schools").update({ custom_domain: null, custom_domain_status: "none" }).eq("id", c.schoolId);
  return { ok: true, info: await loadInfo(c.sb, c.schoolId) };
});

/** A school without a domain asks us to find and register one for them. */
export const requestDomainServer = createServerFn({ method: "POST" })
  .validator((input: { wanted: string; note?: string }) => input)
  .handler(async ({ data }): Promise<Result<{}>> => {
    const c = await schoolCtx();
    if (!c.ok) return c;
    const wanted = data.wanted.trim().slice(0, 120);
    if (wanted.length < 3) return { ok: false, error: "Tell us the name you would like, for example your school's name." };
    const note = (data.note ?? "").trim().slice(0, 500) || null;
    const { error } = await c.sb.from("domain_requests").insert({ school_id: c.schoolId, wanted_name: wanted, note });
    if (error) return { ok: false, error: "Could not save your request." };
    await sendSimpleEmail({
      to: SUPPORT_EMAIL,
      subject: `Domain request: ${wanted}`,
      text: `School ${c.schoolId} wants a domain: ${wanted}\n${note ?? ""}`,
      html: `<p>School <b>${c.schoolId}</b> wants a domain: <b>${wanted}</b></p><p>${note ?? ""}</p>`,
    });
    return { ok: true };
  });
