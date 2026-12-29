import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  CheckCircle2,
  ChevronRight,
  Loader2,
  Mail,
  MessageCircle,
  MessageSquareText,
  Send,
} from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, Pill } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MessagingHub } from "@/components/messaging/MessagingHub";
import { WhatsAppIntegration } from "@/components/settings/WhatsAppIntegration";
import { useAuth } from "@/lib/auth-context";
import { getReminderStatusServer, sendFeeRemindersServer } from "@/lib/reminder-engine.server";

export const Route = createFileRoute("/principal/messages")({
  head: () => ({
    meta: [
      { title: "Messages & Reminders — SchoolPay Lite" },
      { name: "description", content: "Connect WhatsApp, SMS and Email, and send fee reminders to parents from one place." },
    ],
  }),
  component: MessagesPage,
});

type Key = "whatsapp" | "sms" | "email";

const DEFAULT_TEMPLATE =
  "Dear parent, {{pupil_name}}'s fee balance of {{amount_due}} is outstanding. Please pay via SchoolPay Lite. — {{school_name}}";

const CHANNELS: { key: Key; label: string; icon: typeof Mail; blurb: string }[] = [
  { key: "whatsapp", label: "WhatsApp", icon: MessageCircle, blurb: "Best reach. Parents read it within minutes." },
  { key: "sms", label: "SMS", icon: MessageSquareText, blurb: "Works on any phone, even without data." },
  { key: "email", label: "Email", icon: Mail, blurb: "Built in. No setup needed, it also backs up the other channels when a parent has no phone number." },
];

function MessagesPage() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? "";
  const [channels, setChannels] = useState<Record<Key, boolean> | null>(null);
  const [unpaid, setUnpaid] = useState(0);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<Key | null>(null);
  const [tab, setTab] = useState<"reminders" | "sms">("reminders");
  const [template, setTemplate] = useState(DEFAULT_TEMPLATE);
  const [sending, setSending] = useState(false);
  const [last, setLast] = useState<{ sent: number; failed: number; channel: string } | null>(null);

  async function reload() {
    setLoading(true);
    const r = await getReminderStatusServer({ data: { schoolId } }).catch(() => null);
    setLoading(false);
    if (r && r.ok) {
      setChannels(r.channels);
      setUnpaid(r.unpaidCount);
    }
  }
  useEffect(() => {
    if (schoolId) void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schoolId]);

  const anyOn = !!channels && (channels.whatsapp || channels.sms || channels.email);
  const using = channels?.whatsapp ? "WhatsApp" : channels?.sms ? "SMS" : channels?.email ? "Email" : null;

  async function send() {
    setSending(true);
    setLast(null);
    const r = await sendFeeRemindersServer({ data: { schoolId, template } });
    setSending(false);
    if (!r.ok) return toast.error(r.error);
    setLast({ sent: r.sent, failed: r.failed, channel: r.channel });
    if (r.sent > 0) toast.success(`${r.sent} reminder${r.sent === 1 ? "" : "s"} sent by ${r.channel}`);
    else toast.info("Nothing new to send", { description: "Parents with a balance were already reminded today, or have no contact details." });
    void reload();
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Messages & Reminders"
        description="Connect how you reach parents, then remind them about unpaid fees."
        actions={
          loading ? (
            <Pill tone="slate"><Loader2 className="size-3 animate-spin" /> Loading</Pill>
          ) : anyOn ? (
            <Pill tone="emerald"><CheckCircle2 className="size-3" /> Ready to send</Pill>
          ) : (
            <Pill tone="gold">Set up a channel</Pill>
          )
        }
      />

      <div role="tablist" className="flex gap-1 rounded-xl border border-hairline bg-secondary/40 p-1 text-sm">
        {([["reminders", "Fee reminders"], ["sms", "SMS & credits"]] as const).map(([k, label]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`flex-1 rounded-lg px-3 py-2 font-medium transition ${tab === k ? "bg-card shadow-sm" : "text-muted-foreground"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "sms" ? <MessagingHub callbackPath="/principal/messages" /> : null}

      {tab === "reminders" ? (<>
      {/* Step 1 */}
      <SectionCard title="1. Choose how to reach parents" description="WhatsApp first, then SMS, then email. Email is always ready.">
        <ul className="divide-y divide-border/70">
          {CHANNELS.map((c) => {
            const Icon = c.icon;
            const on = channels?.[c.key] ?? false;
            return (
              <li key={c.key}>
                <button
                  type="button"
                  onClick={() => { if (c.key === "sms") setTab("sms"); else if (c.key !== "email") setOpen(c.key); }}
                  className="flex w-full items-center gap-4 py-4 text-left transition hover:bg-muted/40 sm:px-2"
                >
                  <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${on ? "bg-emerald/10 text-emerald" : "bg-muted text-muted-foreground"}`}>
                    <Icon className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{c.label}</span>
                    <span className="block text-xs text-muted-foreground">{c.blurb}</span>
                  </span>
                  {on ? <Pill tone="emerald">{c.key === "email" ? "Ready" : c.key === "sms" ? "Live" : "Connected"}</Pill> : <Pill tone="slate">{c.key === "email" ? "Unavailable" : c.key === "sms" ? "Activating" : "Set up"}</Pill>}
                  {c.key === "email" ? null : <ChevronRight className="size-4 shrink-0 text-muted-foreground" />}
                </button>
              </li>
            );
          })}
        </ul>
      </SectionCard>

      {/* Step 2 */}
      <SectionCard title="2. Write your reminder" description="This is the message parents get. The words in double curly brackets fill in automatically.">
        <div className="space-y-3">
          <Label htmlFor="tpl">Message</Label>
          <Textarea id="tpl" value={template} onChange={(e) => setTemplate(e.target.value)} className="min-h-28" maxLength={600} />
          <div className="flex flex-wrap gap-2 text-xs">
            {["{{pupil_name}}", "{{amount_due}}", "{{school_name}}"].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTemplate((v) => `${v} ${t}`)}
                className="rounded-full border border-hairline bg-muted/50 px-2.5 py-1 font-mono hover:bg-muted"
              >
                + {t}
              </button>
            ))}
            <button type="button" onClick={() => setTemplate(DEFAULT_TEMPLATE)} className="px-1 text-muted-foreground underline">
              Reset
            </button>
          </div>
        </div>
      </SectionCard>

      {/* Step 3 */}
      <SectionCard title="3. Send" description="Each parent is reminded at most once a day.">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-hairline bg-secondary/40 p-4">
          <div>
            <p className="font-display text-3xl font-semibold numeric">{loading ? "…" : unpaid}</p>
            <p className="text-xs text-muted-foreground">unpaid invoice{unpaid === 1 ? "" : "s"}</p>
          </div>
          <div className="text-right text-xs text-muted-foreground">
            {using ? <>Will send by <strong className="text-foreground">{using}</strong></> : "No channel connected yet"}
          </div>
        </div>
        <Button className="mt-4 w-full sm:w-auto" onClick={send} disabled={sending || !anyOn || unpaid === 0}>
          {sending ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : <Send className="mr-1.5 size-4" />}
          {sending ? "Sending…" : "Send reminders now"}
        </Button>
        {!anyOn ? <p className="mt-2 text-xs text-muted-foreground">Connect a channel in step 1 first.</p> : null}
        {anyOn && unpaid === 0 ? <p className="mt-2 text-xs text-muted-foreground">Nobody owes fees right now.</p> : null}
        {last ? (
          <p className="mt-3 rounded-lg bg-muted/50 px-3 py-2 text-xs">
            Last send: <strong>{last.sent}</strong> sent by {last.channel}
            {last.failed > 0 ? `, ${last.failed} could not be sent (no contact details or a provider error)` : ""}.
          </p>
        ) : null}
      </SectionCard>

      </>) : null}

      <Dialog open={open !== null} onOpenChange={(o) => { if (!o) { setOpen(null); void reload(); } }}>
        <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-display">
              {open === "whatsapp" ? "WhatsApp" : "Email"} setup
            </DialogTitle>
          </DialogHeader>
          {open === "whatsapp" ? <WhatsAppIntegration embedded /> : null}
                    
        </DialogContent>
      </Dialog>
    </div>
  );
}
