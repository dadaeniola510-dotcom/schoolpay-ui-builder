import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, Coins, Loader2, MessageSquareText, Send, Smartphone } from "lucide-react";

import { SectionCard, Pill } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/auth-context";
import { CATEGORIES } from "@/lib/messaging-constants";
import {
  getMessagingOverviewServer,
  saveNotificationPrefsServer,
  type MessagingOverview,
} from "@/lib/messaging.server";
import { initializeCreditPurchaseServer, verifyFeePayment } from "@/lib/paystack.server";
import {
  getSmsHistoryServer,
  previewSmsBroadcastServer,
  sendSmsBroadcastServer,
  type SmsPreview,
} from "@/lib/sms.server";
import { smsSegments } from "@/lib/sms-utils";
import { useClasses } from "@/lib/supabase-data";

const naira = (n: number) => `₦${Math.round(n).toLocaleString("en-NG")}`;
const TOPUPS = [100, 500, 1500, 5000];
/** Categories that actually send an SMS today. */
const WIRED: string[] = ["fee_reminder", "payment_receipt", "absence"];

const TYPE_LABEL: Record<string, string> = {
  purchase: "Top-up",
  starter: "Free starter credits",
  promo: "Bonus credits",
  reserve: "Held for sending",
  debit: "SMS sent",
  release: "Returned (not sent)",
  refund: "Refund",
  adjustment: "Adjustment",
};

type Audience = "all" | "class" | "owing";

export function MessagingHub({ callbackPath }: { callbackPath: "/principal/messages" | "/dashboard/owner/messages" }) {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? "";
  const classes = useClasses(schoolId);
  const [ov, setOv] = useState<MessagingOverview | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [history, setHistory] = useState<Awaited<ReturnType<typeof getSmsHistoryServer>> | null>(null);

  const reload = useCallback(async () => {
    if (!schoolId) return;
    const [o, h] = await Promise.all([
      getMessagingOverviewServer({ data: { schoolId } }).catch(() => null),
      getSmsHistoryServer({ data: { schoolId } }).catch(() => null),
    ]);
    if (!o || !o.ok) setErr(o && !o.ok ? o.error : "Could not load messaging.");
    else {
      setErr(null);
      setOv(o.overview);
    }
    if (h) setHistory(h);
  }, [schoolId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  // Back from Paystack: confirm the top-up, then clean the address bar.
  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get("reference");
    if (!ref) return;
    window.history.replaceState({}, "", window.location.pathname);
    verifyFeePayment({ data: ref })
      .then((r) => {
        if (r.ok && r.status === "success") toast.success("Credits added to your wallet");
        else toast.info("Payment not confirmed yet", { description: "If you were charged, the credits appear within a minute." });
        void reload();
      })
      .catch(() => toast.error("Could not confirm the payment. Refresh in a minute."));
  }, [reload]);

  if (err) return <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{err}</div>;
  if (!ov) return <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading messaging…</div>;

  return (
    <div className="space-y-6">
      {!ov.smsLive ? (
        <div className="flex gap-3 rounded-xl border border-gold/40 bg-gold/10 p-4 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-gold" />
          <p>
            <strong>SMS is being switched on.</strong> You can top up and set everything up now. Messages start going out as soon as
            it is live. In-app notices and email already work.
          </p>
        </div>
      ) : null}

      <CreditsCard ov={ov} callbackPath={callbackPath} />
      <ComposeCard schoolId={schoolId} ov={ov} classes={classes.data ?? []} onSent={reload} />
      <PrefsCard schoolId={schoolId} ov={ov} onSaved={reload} />
      <HistoryCard ov={ov} history={history} />
    </div>
  );
}

/* ----------------------------- credits ----------------------------- */

function CreditsCard({ ov, callbackPath }: { ov: MessagingOverview; callbackPath: "/principal/messages" | "/dashboard/owner/messages" }) {
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const min = ov.pricing.minRechargeCredits;

  async function buy(credits: number) {
    if (credits < min) return toast.error(`The smallest top-up is ${min} credits.`);
    setBusy(credits);
    const r = await initializeCreditPurchaseServer({ data: { credits, callbackPath } }).catch(() => null);
    setBusy(null);
    if (!r || !r.ok) return toast.error(r && !r.ok ? r.error : "Could not start the payment.");
    window.location.href = r.authorizationUrl;
  }

  const lowBalance = ov.wallet.balance <= ov.pricing.lowBalanceThreshold;
  const customNum = Math.floor(Number(custom) || 0);

  return (
    <SectionCard title="Message credits" description={`1 credit = ${naira(ov.pricing.nairaPerCredit)}. One SMS uses ${ov.pricing.smsCredits} credit${ov.pricing.smsCredits === 1 ? "" : "s"}. Credits never expire.`}>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-hairline bg-secondary/40 p-4 sm:col-span-1">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Coins className="size-3.5" /> Balance</p>
          <p className="mt-1 font-display text-4xl font-semibold numeric">{ov.wallet.balance.toLocaleString()}</p>
          <p className="text-xs text-muted-foreground">about {Math.floor(ov.wallet.balance / ov.pricing.smsCredits).toLocaleString()} SMS</p>
          {lowBalance ? <Pill tone="gold" className="mt-2">Running low</Pill> : null}
        </div>
        <dl className="grid grid-cols-3 gap-3 text-center sm:col-span-2">
          {[
            ["Free", ov.wallet.promo],
            ["Bought", ov.wallet.purchased],
            ["Used", ov.wallet.consumed],
          ].map(([k, v]) => (
            <div key={k as string} className="rounded-xl border border-hairline p-3">
              <dt className="text-xs text-muted-foreground">{k}</dt>
              <dd className="mt-1 font-display text-xl font-semibold numeric">{(v as number).toLocaleString()}</dd>
            </div>
          ))}
          <div className="col-span-3 rounded-xl border border-hairline p-3 text-left text-xs text-muted-foreground">
            Sent today: <strong className="text-foreground">{ov.sentToday}</strong> of {ov.pricing.dailyCap} allowed per day.
          </div>
        </dl>
      </div>

      <p className="mt-5 text-sm font-medium">Top up</p>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {TOPUPS.map((c) => (
          <button
            key={c}
            type="button"
            disabled={busy !== null}
            onClick={() => buy(c)}
            className="rounded-xl border border-hairline bg-card p-3 text-left transition hover:border-gold disabled:opacity-60"
          >
            <span className="block font-display text-lg font-semibold numeric">{c.toLocaleString()}</span>
            <span className="block text-xs text-muted-foreground">{naira(c * ov.pricing.nairaPerCredit)}</span>
            {busy === c ? <Loader2 className="mt-1 size-3.5 animate-spin" /> : null}
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <div>
          <Label htmlFor="custom-credits" className="text-xs">Or choose your own amount (min {min})</Label>
          <input
            id="custom-credits"
            inputMode="numeric"
            value={custom}
            onChange={(e) => setCustom(e.target.value.replace(/[^\d]/g, "").slice(0, 5))}
            placeholder="e.g. 250"
            className="mt-1 h-10 w-40 rounded-lg border border-hairline bg-background px-3 text-sm"
          />
        </div>
        <Button variant="outline" disabled={busy !== null || customNum < min} onClick={() => buy(customNum)}>
          {customNum >= min ? `Pay ${naira(customNum * ov.pricing.nairaPerCredit)}` : "Pay"}
        </Button>
      </div>
    </SectionCard>
  );
}

/* ----------------------------- compose ----------------------------- */

function ComposeCard({
  schoolId,
  ov,
  classes,
  onSent,
}: {
  schoolId: string;
  ov: MessagingOverview;
  classes: { id: string; name: string }[];
  onSent: () => void;
}) {
  const [audience, setAudience] = useState<Audience>("all");
  const [classId, setClassId] = useState("");
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<SmsPreview | null>(null);
  const [sending, setSending] = useState(false);

  const segs = useMemo(() => smsSegments(text.trim()), [text]);
  const ready = text.trim().length >= 5 && (audience !== "class" || !!classId);

  useEffect(() => {
    if (!ready) {
      setPreview(null);
      return;
    }
    const t = setTimeout(async () => {
      const r = await previewSmsBroadcastServer({ data: { schoolId, audience, classId: classId || null, text } }).catch(() => null);
      if (r && r.ok) setPreview(r);
    }, 400);
    return () => clearTimeout(t);
  }, [ready, schoolId, audience, classId, text]);

  const short = !!preview && preview.creditsTotal > preview.balance;

  async function send() {
    if (!preview) return;
    if (!confirm(`Send this SMS to ${preview.recipients} parent${preview.recipients === 1 ? "" : "s"}? It will use ${preview.creditsTotal} credits.`)) return;
    setSending(true);
    const r = await sendSmsBroadcastServer({ data: { schoolId, audience, classId: classId || null, text } }).catch(() => null);
    setSending(false);
    if (!r || !r.ok) return toast.error(r && !r.ok ? r.error : "Could not send.");
    if (r.sent > 0) toast.success(`${r.sent} SMS sent`);
    if (r.stoppedReason) toast.error(r.stoppedReason);
    else if (r.sent === 0) toast.info("Nothing was sent", { description: "Parents need a phone number and must have agreed to SMS." });
    setText("");
    onSent();
  }

  return (
    <SectionCard title="Send an SMS to parents" description="Only parents who agreed to SMS get it. Each parent gets one message, even with several children.">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label className="text-xs">Who should get it?</Label>
          <select
            value={audience}
            onChange={(e) => setAudience(e.target.value as Audience)}
            className="mt-1 h-10 w-full rounded-lg border border-hairline bg-background px-3 text-sm"
          >
            <option value="all">All parents</option>
            <option value="class">Parents of one class</option>
            <option value="owing">Parents who owe fees</option>
          </select>
        </div>
        {audience === "class" ? (
          <div>
            <Label className="text-xs">Class</Label>
            <select
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-hairline bg-background px-3 text-sm"
            >
              <option value="">Choose a class…</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
        ) : null}
      </div>

      <Label htmlFor="sms-text" className="mt-4 block text-xs">Message</Label>
      <Textarea
        id="sms-text"
        value={text}
        onChange={(e) => setText(e.target.value.slice(0, 612))}
        placeholder="e.g. Dear parent, school resumes on Monday 12 January. {{school_name}}"
        className="mt-1 min-h-28"
      />
      <div className="mt-1 flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
        <span>{text.length} characters · {segs} SMS part{segs === 1 ? "" : "s"} each</span>
        <span>Tip: type {"{{school_name}}"} to add your school name. Avoid the ₦ sign, it makes messages longer.</span>
      </div>

      {preview ? (
        <div className="mt-4 rounded-xl border border-hairline bg-secondary/40 p-4 text-sm">
          <p>
            Will reach <strong>{preview.recipients}</strong> parent{preview.recipients === 1 ? "" : "s"} and use{" "}
            <strong>{preview.creditsTotal}</strong> credits ({naira(preview.creditsTotal * preview.nairaPerCredit)}).
          </p>
          {preview.noConsent + preview.noPhone > 0 ? (
            <p className="mt-1 text-xs text-muted-foreground">
              Skipped: {preview.noConsent} have not agreed to SMS, {preview.noPhone} have no valid phone number.
            </p>
          ) : null}
          {short ? <p className="mt-1 text-xs font-medium text-destructive">You have {preview.balance} credits. Top up first.</p> : null}
        </div>
      ) : null}

      <Button className="mt-4" onClick={send} disabled={sending || !preview || preview.recipients === 0 || short || !ov.smsLive}>
        {sending ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : <Send className="mr-1.5 size-4" />}
        {sending ? "Sending…" : "Send SMS"}
      </Button>
      {!ov.smsLive ? <p className="mt-2 text-xs text-muted-foreground">Sending opens once SMS is switched on.</p> : null}
    </SectionCard>
  );
}

/* --------------------------- automatic SMS --------------------------- */

function PrefsCard({ schoolId, ov, onSaved }: { schoolId: string; ov: MessagingOverview; onSaved: () => void }) {
  const [prefs, setPrefs] = useState(ov.prefs);
  const [saving, setSaving] = useState(false);
  useEffect(() => setPrefs(ov.prefs), [ov.prefs]);
  const dirty = JSON.stringify(prefs) !== JSON.stringify(ov.prefs);

  async function save() {
    setSaving(true);
    const r = await saveNotificationPrefsServer({ data: { schoolId, prefs } }).catch(() => null);
    setSaving(false);
    if (!r || !r.ok) return toast.error(r && !r.ok ? r.error : "Could not save.");
    toast.success("Saved");
    onSaved();
  }

  return (
    <SectionCard
      title="Automatic messages"
      description="In-app notices are always free. Turn SMS on only for what you want to pay for. Parents must agree to SMS first."
    >
      <ul className="divide-y divide-border/70">
        {CATEGORIES.filter((c) => WIRED.includes(c.key)).map((c) => {
          const p = prefs.find((x) => x.category === c.key)!;
          return (
            <li key={c.key} className="flex items-center gap-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{c.label}</p>
                <p className="text-xs text-muted-foreground">{c.blurb}</p>
              </div>
              <Pill tone="emerald" className="hidden sm:inline-flex"><CheckCircle2 className="size-3" /> In-app free</Pill>
              <label className="flex items-center gap-2 text-xs">
                <Smartphone className="size-3.5 text-muted-foreground" /> SMS
                <Switch
                  checked={p.sms}
                  disabled={!ov.canEdit}
                  onCheckedChange={(v) => setPrefs((all) => all.map((x) => (x.category === c.key ? { ...x, sms: v } : x)))}
                />
              </label>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">WhatsApp unlocks once your school business is verified.</p>
      {ov.canEdit ? (
        <Button className="mt-3" onClick={save} disabled={!dirty || saving}>
          {saving ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null} Save
        </Button>
      ) : (
        <p className="mt-3 text-xs text-muted-foreground">Only the school owner can change these.</p>
      )}
    </SectionCard>
  );
}

/* ------------------------------ history ------------------------------ */

function HistoryCard({ ov, history }: { ov: MessagingOverview; history: Awaited<ReturnType<typeof getSmsHistoryServer>> | null }) {
  const rows = history && "rows" in history ? history.rows : [];
  return (
    <SectionCard title="Credit history" description="Every top-up and every message, so the numbers always add up.">
      {ov.transactions.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing yet.</p>
      ) : (
        <ul className="divide-y divide-border/70 text-sm">
          {ov.transactions
            .filter((t) => t.type !== "reserve" && t.type !== "release")
            .map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 py-2.5">
                <span>
                  {TYPE_LABEL[t.type] ?? t.type}
                  <span className="block text-xs text-muted-foreground">{new Date(t.createdAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}</span>
                </span>
                <span className="text-right">
                  <span className={`numeric font-medium ${t.delta > 0 ? "text-emerald" : ""}`}>{t.delta > 0 ? `+${t.delta}` : t.type === "debit" ? "−" : ""}</span>
                  <span className="block text-xs text-muted-foreground">balance {t.balanceAfter}</span>
                </span>
              </li>
            ))}
        </ul>
      )}
      {rows.length > 0 ? (
        <>
          <p className="mt-5 flex items-center gap-1.5 text-sm font-medium"><MessageSquareText className="size-4" /> Recent SMS</p>
          <ul className="mt-2 divide-y divide-border/70 text-xs">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 py-2">
                <span className="capitalize">{r.category.replace("_", " ")}</span>
                <span className="text-muted-foreground">{new Date(r.createdAt).toLocaleString("en-NG", { dateStyle: "short", timeStyle: "short" })}</span>
                <Pill tone={r.status === "failed" ? "danger" : r.status === "queued" ? "slate" : "emerald"}>{r.status}</Pill>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </SectionCard>
  );
}
