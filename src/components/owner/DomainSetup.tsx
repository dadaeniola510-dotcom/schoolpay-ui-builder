import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, Globe, Loader2, ShoppingCart } from "lucide-react";
import { toast } from "sonner";

import { Pill, SectionCard } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  checkDomainServer,
  connectDomainServer,
  getDomainInfoServer,
  removeDomainServer,
  requestDomainServer,
  type DomainInfo,
} from "@/lib/domains.server";

function copy(text: string) {
  void navigator.clipboard?.writeText(text);
  toast.success("Copied");
}

/** Website address: free address by default, or connect / request a domain. */
export function DomainSetup() {
  const [info, setInfo] = useState<DomainInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [domain, setDomain] = useState("");
  const [wanted, setWanted] = useState("");
  const [busy, setBusy] = useState<"connect" | "check" | "remove" | "request" | null>(null);
  const [mode, setMode] = useState<"have" | "need" | null>(null);
  const [requested, setRequested] = useState(false);

  useEffect(() => {
    void getDomainInfoServer().then((r) => (r.ok ? setInfo(r.info) : setError(r.error)));
  }, []);

  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!info) {
    return (
      <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Loading…
      </div>
    );
  }

  async function connect() {
    setBusy("connect");
    const r = await connectDomainServer({ data: { domain } });
    setBusy(null);
    if (!r.ok) return toast.error(r.error);
    setInfo(r.info);
    setDomain("");
  }
  async function check() {
    setBusy("check");
    const r = await checkDomainServer();
    setBusy(null);
    if (!r.ok) return toast.error(r.error);
    setInfo(r.info);
    toast(r.message);
  }
  async function remove() {
    if (!confirm("Disconnect this domain? Your free address keeps working.")) return;
    setBusy("remove");
    const r = await removeDomainServer();
    setBusy(null);
    if (r.ok) setInfo(r.info);
  }
  async function request() {
    setBusy("request");
    const r = await requestDomainServer({ data: { wanted } });
    setBusy(null);
    if (!r.ok) return toast.error(r.error);
    setRequested(true);
  }

  return (
    <div className="space-y-6">
      <SectionCard
        title="Your free website address"
        description="Always works. Share this with parents today."
        actions={<Pill tone="emerald">Live</Pill>}
      >
        {info.freeUrl ? (
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1 truncate rounded-lg border border-hairline bg-muted/40 px-3 py-2.5 text-sm">{info.freeUrl.replace(/^https?:\/\//, "")}</div>
            <Button variant="outline" size="icon" onClick={() => copy(info.freeUrl!)} aria-label="Copy address">
              <Copy className="size-4" />
            </Button>
            <a href={info.freeUrl} target="_blank" rel="noreferrer">
              <Button variant="outline" size="icon" aria-label="Open website">
                <ExternalLink className="size-4" />
              </Button>
            </a>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Your address is created when your school is approved.</p>
        )}
      </SectionCard>

      <SectionCard
        title="Your own domain"
        description="Like www.yourschool.com.ng. It shows the same school website, on your own name."
        actions={
          info.domain ? <Pill tone={info.status === "active" ? "emerald" : "gold"}>{info.status === "active" ? "Live" : "Waiting for DNS"}</Pill> : null
        }
      >
        {info.domain ? (
          <div className="space-y-5">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Globe className="size-4 text-muted-foreground" /> {info.domain}
            </div>

            {info.status === "active" ? (
              <p className="flex items-center gap-2 text-sm text-emerald">
                <Check className="size-4" /> Connected. Visitors to {info.domain} see your school website.
              </p>
            ) : (
              <>
                {info.problem ? (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{info.problem}</div>
                ) : null}
                <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
                  <li>Open the website where you bought the domain (your registrar) and sign in.</li>
                  <li>Find <strong>DNS</strong> or <strong>Manage DNS</strong> for {info.domain}.</li>
                  <li>Add the record{info.records.length > 1 ? "s" : ""} below exactly as shown, then save.</li>
                  <li>Come back and tap <strong>Check now</strong>. It can take a few minutes, sometimes a few hours.</li>
                </ol>
                <div className="space-y-3">
                  {info.records.map((r, i) => (
                    <div key={r.type + r.host} className="rounded-xl border border-hairline bg-card p-4">
                      <p className="text-sm font-semibold">
                        Record {i + 1}{r.note ? <span className="font-normal text-muted-foreground"> — {r.note}</span> : null}
                      </p>
                      <dl className="mt-3 space-y-3 text-sm">
                        {([
                          ["Type", r.type],
                          ["Name (or Host)", r.host],
                          ["Value (or Points to)", r.value],
                        ] as const).map(([label, val]) => (
                          <div key={label}>
                            <dt className="text-xs uppercase tracking-wide text-muted-foreground">{label}</dt>
                            <dd className="mt-1 flex items-start justify-between gap-2">
                              <code className="min-w-0 break-all rounded-md bg-muted px-2 py-1 font-mono text-[13px]">{val}</code>
                              <button
                                onClick={() => copy(val)}
                                className="shrink-0 rounded-md border border-hairline p-1.5 text-muted-foreground hover:text-foreground"
                                aria-label={`Copy ${label}`}
                              >
                                <Copy className="size-4" />
                              </button>
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  ))}
                </div>
                <div className="rounded-xl bg-muted/50 p-3 text-xs leading-relaxed text-muted-foreground">
                  <p className="font-medium text-foreground">Good to know</p>
                  <ul className="mt-1 list-disc space-y-1 pl-4">
                    <li>Type the Name exactly as shown. Don&apos;t add your domain at the end, because most registrars add it for you.</li>
                    <li><strong>@</strong> means &quot;the domain itself&quot;. If your registrar doesn&apos;t accept @, leave the Name empty.</li>
                    <li>If the same Name already has an old record of the same kind, delete the old one first.</li>
                    <li>Leave TTL at the default (or 300).</li>
                  </ul>
                </div>
                {!info.automatic ? (
                  <p className="text-xs text-muted-foreground">Our team has been told and will confirm when your domain is live.</p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => void check()} disabled={busy !== null}>
                    {busy === "check" ? <Loader2 className="mr-2 size-4 animate-spin" /> : null} Check now
                  </Button>
                  <p className="self-center text-xs text-muted-foreground">Stuck? Message us on WhatsApp and we will do it with you.</p>
                </div>
              </>
            )}
            <Button variant="outline" size="sm" onClick={() => void remove()} disabled={busy !== null}>
              Disconnect domain
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setMode("have")}
                className={`rounded-xl border p-4 text-left transition ${mode === "have" ? "border-foreground bg-muted/50" : "border-border hover:border-foreground/40"}`}
              >
                <Globe className="mb-2 size-5 text-muted-foreground" />
                <p className="text-sm font-semibold">I already have a domain</p>
                <p className="mt-0.5 text-xs text-muted-foreground">Connect it in a few steps. We guide you.</p>
              </button>
              <button
                type="button"
                onClick={() => setMode("need")}
                className={`rounded-xl border p-4 text-left transition ${mode === "need" ? "border-foreground bg-muted/50" : "border-border hover:border-foreground/40"}`}
              >
                <ShoppingCart className="mb-2 size-5 text-muted-foreground" />
                <p className="text-sm font-semibold">I need a domain</p>
                <p className="mt-0.5 text-xs text-muted-foreground">Tell us the name you want. We register it and connect it for you.</p>
              </button>
            </div>

            {mode === "have" ? (
              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="dom">Your domain</label>
                <div className="flex gap-2">
                  <Input id="dom" value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="www.yourschool.com.ng" />
                  <Button onClick={() => void connect()} disabled={busy !== null || !domain.trim()}>
                    {busy === "connect" ? <Loader2 className="mr-2 size-4 animate-spin" /> : null} Connect
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">Tip: connecting the version that starts with www is the simplest.</p>
              </div>
            ) : null}

            {mode === "need" ? (
              requested ? (
                <p className="flex items-center gap-2 text-sm text-emerald">
                  <Check className="size-4" /> Request received. We will contact you with the price and next steps.
                </p>
              ) : (
                <div className="space-y-2">
                  <label className="text-sm font-medium" htmlFor="want">Name you would like</label>
                  <div className="flex gap-2">
                    <Input id="want" value={wanted} onChange={(e) => setWanted(e.target.value)} placeholder="e.g. kingdavidschools" />
                    <Button onClick={() => void request()} disabled={busy !== null || wanted.trim().length < 3}>
                      {busy === "request" ? <Loader2 className="mr-2 size-4 animate-spin" /> : null} Request
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">Most schools use a .com.ng or .ng domain. We will suggest the best available one.</p>
                </div>
              )
            ) : null}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
