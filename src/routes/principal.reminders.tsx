import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { MessageSquareText, Mail, MessageCircle, Send, Loader2, CheckCircle2, XCircle, Settings } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, Pill } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth-context";
import {
  sendFeeRemindersServer,
  getReminderStatusServer,
} from "@/lib/reminder-engine.server";

export const Route = createFileRoute("/principal/reminders")({
  head: () => ({
    meta: [
      { title: "Reminder Settings — SchoolPay Lite" },
      { name: "description", content: "Send fee reminders to parents across SMS, Email and WhatsApp." },
      { property: "og:title", content: "Reminder Settings — SchoolPay Lite" },
      { property: "og:description", content: "Send fee reminders to parents across SMS, Email and WhatsApp." },
    ],
  }),
  component: RemindersPage,
});

type ChannelInfo = {
  key: "sms" | "email" | "whatsapp";
  label: string;
  icon: typeof MessageSquareText;
  connected: boolean;
};

const DEFAULT_TEMPLATE = `Dear parent, {{pupil_name}}'s fee balance of {{amount_due}} is outstanding. Please pay via SchoolPay Lite. — {{school_name}}`;

function RemindersPage() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? "";
  const [channels, setChannels] = useState<{ sms: boolean; email: boolean; whatsapp: boolean } | null>(null);
  const [unpaidCount, setUnpaidCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [template, setTemplate] = useState(DEFAULT_TEMPLATE);
  const [lastResult, setLastResult] = useState<{ sent: number; failed: number; channel: string } | null>(null);

  async function reload() {
    setLoading(true);
    const r = await getReminderStatusServer({ data: { schoolId } });
    setLoading(false);
    if (r.ok) {
      setChannels(r.channels);
      setUnpaidCount(r.unpaidCount);
    }
  }

  useEffect(() => { reload(); /* eslint-disable-next-line */ }, [schoolId]);

  async function sendReminders() {
    setSending(true);
    setLastResult(null);
    const r = await sendFeeRemindersServer({ data: { schoolId } });
    setSending(false);
    if (!r.ok) {
      toast.error(r.error);
      return;
    }
    setLastResult({ sent: r.sent, failed: r.failed, channel: r.channel });
    if (r.sent > 0) {
      toast.success(`${r.sent} reminder(s) sent via ${r.channel}`, {
        description: r.failed > 0 ? `${r.failed} failed` : undefined,
      });
    } else {
      toast.info("No new reminders to send", {
        description: "All parents with outstanding fees have already been reminded today, or no contact info is available.",
      });
    }
    reload();
  }

  const channelList: ChannelInfo[] = [
    { key: "sms", label: "SMS", icon: MessageSquareText, connected: channels?.sms ?? false },
    { key: "email", label: "Email", icon: Mail, connected: channels?.email ?? false },
    { key: "whatsapp", label: "WhatsApp", icon: MessageCircle, connected: channels?.whatsapp ?? false },
  ];

  const anyConnected = channels && (channels.sms || channels.email || channels.whatsapp);
  const activeChannel = channels?.whatsapp ? "WhatsApp" : channels?.sms ? "SMS" : channels?.email ? "Email" : null;

  return (
    <div>
      <PageHeader
        title="Fee Reminders"
        description="Send fee-payment reminders to parents through your configured channels."
        actions={
          loading ? (
            <Pill tone="slate"><Loader2 className="size-3 animate-spin" /> Loading…</Pill>
          ) : anyConnected ? (
            <Pill tone="emerald"><CheckCircle2 className="size-3" /> {activeChannel} active</Pill>
          ) : (
            <Pill tone="danger"><XCircle className="size-3" /> No channels connected</Pill>
          )
        }
      />

      <div className="space-y-5">
        {/* Channel status */}
        <SectionCard
          title="Communication Channels"
          description="Reminders use only channels that are actually connected and tested."
        >
          <div className="grid gap-3 sm:grid-cols-3">
            {channelList.map((c) => {
              const Icon = c.icon;
              return (
                <div
                  key={c.key}
                  className={`flex items-center gap-3 rounded-lg border p-4 ${
                    c.connected ? "border-emerald/30 bg-emerald/5" : "border-hairline bg-secondary/30"
                  }`}
                >
                  <Icon className={`size-5 ${c.connected ? "text-emerald" : "text-muted-foreground"}`} />
                  <div className="flex-1">
                    <p className="text-sm font-medium">{c.label}</p>
                    <p className="text-xs text-muted-foreground">
                      {c.connected ? "Connected" : "Not configured"}
                    </p>
                  </div>
                  {c.connected ? (
                    <CheckCircle2 className="size-4 text-emerald" />
                  ) : (
                    <XCircle className="size-4 text-muted-foreground" />
                  )}
                </div>
              );
            })}
          </div>
          {!anyConnected && (
            <div className="mt-4 rounded-lg border border-amber/30 bg-amber/5 p-4">
              <p className="text-sm text-amber-foreground">
                No communication channels are connected. Configure and test at least one channel in Communication Settings before sending reminders.
              </p>
              <Button variant="outline" size="sm" className="mt-3" asChild>
                <Link to="/principal/communication-settings">
                  <Settings className="mr-1.5 size-4" /> Go to Communication Settings
                </Link>
              </Button>
            </div>
          )}
        </SectionCard>

        {/* Reminder template */}
        <SectionCard
          title="Reminder Message Template"
          description="Customise the message parents receive. Tokens are replaced automatically."
        >
          <div className="space-y-3">
            <Label>Message template</Label>
            <Textarea
              value={template}
              onChange={(e) => setTemplate(e.target.value)}
              className="min-h-28"
            />
            <p className="text-xs text-muted-foreground">
              Available tokens: <code>{"{{pupil_name}}"}</code>, <code>{"{{amount_due}}"}</code>, <code>{"{{school_name}}"}</code>
            </p>
          </div>
        </SectionCard>

        {/* Send reminders */}
        <SectionCard
          title="Send Reminders"
          description="Sends a reminder to parents of pupils with outstanding fee balances."
        >
          {loading ? (
            <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Checking unpaid invoices…
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-lg border border-hairline bg-secondary/40 p-4">
                <div>
                  <p className="text-sm font-medium">Unpaid invoices</p>
                  <p className="text-xs text-muted-foreground">
                    {unpaidCount} parent(s) have outstanding fees
                  </p>
                </div>
                <span className="text-2xl font-semibold numeric">{unpaidCount}</span>
              </div>

              {lastResult && (
                <div className="rounded-lg border border-hairline p-4">
                  <p className="text-sm font-medium">Last send result</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {lastResult.sent} sent via {lastResult.channel}
                    {lastResult.failed > 0 ? `, ${lastResult.failed} failed` : ""}
                  </p>
                </div>
              )}

              <Button
                onClick={sendReminders}
                disabled={sending || !anyConnected || unpaidCount === 0}
              >
                {sending ? (
                  <><Loader2 className="mr-1.5 size-4 animate-spin" /> Sending…</>
                ) : (
                  <><Send className="mr-1.5 size-4" /> Send Reminders Now</>
                )}
              </Button>
              {!anyConnected && (
                <p className="text-xs text-muted-foreground">
                  Connect a communication channel first.
                </p>
              )}
              {anyConnected && unpaidCount === 0 && (
                <p className="text-xs text-muted-foreground">
                  No unpaid invoices to send reminders for.
                </p>
              )}
              <p className="text-xs text-muted-foreground">
                Reminders are sent once per day per pupil to avoid duplicates. Fallback priority: WhatsApp → SMS → Email.
              </p>
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
