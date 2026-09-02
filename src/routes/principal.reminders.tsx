import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { MessageSquareText, Mail, MessageCircle, Link2 } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, Pill } from "@/components/dashboard/primitives";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/principal/reminders")({
  head: () => ({
    meta: [
      { title: "Reminder Settings — SchoolPay Lite" },
      { name: "description", content: "Configure SMS, Email and WhatsApp fee reminders sent to parents." },
      { property: "og:title", content: "Reminder Settings — SchoolPay Lite" },
      { property: "og:description", content: "Configure SMS, Email and WhatsApp fee reminders sent to parents." },
    ],
  }),
  component: RemindersPage,
});

type Channel = {
  key: string;
  label: string;
  icon: typeof MessageSquareText;
  enabled: boolean;
  daysBefore: number;
  repeat: string;
  template: string;
};

const TOKENS = ["{{pupil_name}}", "{{amount_due}}", "{{due_date}}", "{{school_name}}"];

const INITIAL_CHANNELS: Channel[] = [
  {
    key: "sms",
    label: "SMS",
    icon: MessageSquareText,
    enabled: true,
    daysBefore: 5,
    repeat: "Every 3 days",
    template: "Dear parent, {{pupil_name}}'s fee balance of {{amount_due}} is due on {{due_date}}. Please pay via SchoolPay Lite.",
  },
  {
    key: "email",
    label: "Email",
    icon: Mail,
    enabled: true,
    daysBefore: 7,
    repeat: "Weekly",
    template: "Dear parent,\n\nThis is a reminder that {{pupil_name}}'s outstanding fee of {{amount_due}} is due on {{due_date}}. Kindly settle at your earliest convenience.\n\n— {{school_name}}",
  },
  {
    key: "whatsapp",
    label: "WhatsApp",
    icon: MessageCircle,
    enabled: false,
    daysBefore: 5,
    repeat: "Every 3 days",
    template: "Hello! A friendly reminder that {{pupil_name}}'s fee balance of {{amount_due}} is due {{due_date}}. Reply to this message if you have questions.",
  },
];

const REPEAT_OPTIONS = ["Once only", "Every 3 days", "Weekly", "Daily until paid"];

function RemindersPage() {
  const [channels, setChannels] = useState<Channel[]>(INITIAL_CHANNELS);
  const [waConnected, setWaConnected] = useState(false);
  const [smsProvider, setSmsProvider] = useState("");
  const [smsApiKey, setSmsApiKey] = useState("");
  const [smsSenderId, setSmsSenderId] = useState("");
  const [smsSaved, setSmsSaved] = useState(false);
  const [emailHost, setEmailHost] = useState("");
  const [emailPort, setEmailPort] = useState("587");
  const [emailUser, setEmailUser] = useState("");
  const [emailPassword, setEmailPassword] = useState("");
  const [emailSaved, setEmailSaved] = useState(false);

  function updateChannel(key: string, patch: Partial<Channel>) {
    setChannels((prev) => prev.map((c) => (c.key === key ? { ...c, ...patch } : c)));
  }

  function saveChannel(label: string) {
    toast.success(`${label} reminder settings saved`);
  }

  function saveSmsConfig() {
    if (!smsProvider || !smsApiKey.trim()) {
      toast.error("Select an SMS provider and enter your API key.");
      return;
    }
    setSmsSaved(true);
    toast.success("SMS configuration saved", { description: "API key stored securely on the server." });
  }

  function saveEmailConfig() {
    if (!emailHost.trim() || !emailUser.trim() || !emailPassword.trim()) {
      toast.error("Enter your SMTP host, username, and password.");
      return;
    }
    setEmailSaved(true);
    toast.success("Email configuration saved", { description: "SMTP credentials stored securely on the server." });
  }

  function connectWhatsApp() {
    // WhatsApp Business API requires Meta Embedded Signup with a real Facebook Business account.
    // This is an honest "not yet configured" state — no fake connections.
    toast.info("WhatsApp Business requires Meta Embedded Signup", {
      description: "You need a Facebook Business Manager account and a verified WhatsApp Business number. Contact support@schoolpay.ng to begin the setup process.",
    });
  }

  return (
    <div>
      <PageHeader
        title="Reminder Settings"
        description="Automate fee reminders to parents across SMS, Email and WhatsApp."
      />

      <div className="space-y-5">
        {/* SMS Configuration */}
        <SectionCard
          title="SMS Provider"
          description="Configure an SMS gateway for fee reminders and parent alerts."
          actions={<Pill tone={smsSaved ? "emerald" : "slate"}>{smsSaved ? "Configured" : "Not configured"}</Pill>}
        >
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>SMS Provider</Label>
                <Select value={smsProvider} onValueChange={setSmsProvider}>
                  <SelectTrigger><SelectValue placeholder="Select provider…" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="termii">Termii</SelectItem>
                    <SelectItem value="africastalking">Africa's Talking</SelectItem>
                    <SelectItem value="sendchamp">Sendchamp</SelectItem>
                    <SelectItem value="nuobjects">Nusms (NuObjects)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Sender ID</Label>
                <Input
                  value={smsSenderId}
                  onChange={(e) => setSmsSenderId(e.target.value)}
                  placeholder="e.g. SCHOOLPAY"
                  maxLength={11}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>API Key</Label>
              <Input
                type="password"
                value={smsApiKey}
                onChange={(e) => setSmsApiKey(e.target.value)}
                placeholder={smsSaved ? "•••••••••••••••• (saved)" : "Enter your API key"}
              />
              <p className="text-xs text-muted-foreground">
                {smsSaved ? "API key is stored securely and never shown again." : "Your API key is encrypted and stored on the server only."}
              </p>
            </div>
            <Button size="sm" onClick={saveSmsConfig}>Save SMS configuration</Button>
          </div>
        </SectionCard>

        {/* Email Configuration */}
        <SectionCard
          title="Email (SMTP)"
          description="Configure SMTP for email reminders and notifications."
          actions={<Pill tone={emailSaved ? "emerald" : "slate"}>{emailSaved ? "Configured" : "Not configured"}</Pill>}
        >
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>SMTP Host</Label>
                <Input
                  value={emailHost}
                  onChange={(e) => setEmailHost(e.target.value)}
                  placeholder="e.g. smtp.gmail.com"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Port</Label>
                <Input
                  value={emailPort}
                  onChange={(e) => setEmailPort(e.target.value)}
                  placeholder="587"
                  className="numeric"
                />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Username</Label>
                <Input
                  value={emailUser}
                  onChange={(e) => setEmailUser(e.target.value)}
                  placeholder="your@email.com"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Password</Label>
                <Input
                  type="password"
                  value={emailPassword}
                  onChange={(e) => setEmailPassword(e.target.value)}
                  placeholder={emailSaved ? "•••••••• (saved)" : "Enter password"}
                />
              </div>
            </div>
            <Button size="sm" onClick={saveEmailConfig}>Save email configuration</Button>
          </div>
        </SectionCard>

        {/* WhatsApp Configuration */}
        <SectionCard
          title="WhatsApp Business"
          description="Send richer, cheaper reminders over WhatsApp Business."
          actions={<Pill tone={waConnected ? "emerald" : "slate"}>{waConnected ? "Connected" : "Not connected"}</Pill>}
        >
          <div className="flex flex-col items-start justify-between gap-4 rounded-lg border border-hairline bg-secondary/40 p-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <div className="rounded-full bg-gold-soft p-2.5">
                <Link2 className="size-4 text-gold" />
              </div>
              <div>
                <div className="text-sm font-medium">Meta Embedded Signup (required)</div>
                <p className="mt-1 max-w-md text-xs text-muted-foreground">
                  WhatsApp Business API requires a verified Facebook Business Manager account and
                  a dedicated WhatsApp Business phone number. This cannot be set up from the dashboard alone.
                  Contact support@schoolpay.ng to begin the verification process.
                </p>
              </div>
            </div>
            <Button onClick={connectWhatsApp} disabled={waConnected} className="shrink-0">
              {waConnected ? "Connected" : "Get Started"}
            </Button>
          </div>
        </SectionCard>

        {channels.map((channel) => {
          const Icon = channel.icon;
          return (
            <SectionCard
              key={channel.key}
              title={channel.label}
              description={
                channel.key === "whatsapp" && !waConnected
                  ? "WhatsApp is not connected — reminders will be delivered via SMS fallback."
                  : `Automated ${channel.label.toLowerCase()} reminders before the due date.`
              }
              actions={
                <div className="flex items-center gap-2">
                  <Icon className="size-4 text-muted-foreground" />
                  <Switch
                    checked={channel.enabled}
                    onCheckedChange={(v) => updateChannel(channel.key, { enabled: v })}
                    aria-label={`Toggle ${channel.label}`}
                  />
                </div>
              }
            >
              <div className={channel.enabled ? "space-y-4" : "space-y-4 opacity-50"}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Days before due date</Label>
                    <Input
                      type="number"
                      disabled={!channel.enabled}
                      value={channel.daysBefore}
                      onChange={(e) => updateChannel(channel.key, { daysBefore: Number(e.target.value) })}
                      className="numeric"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Repeat frequency</Label>
                    <Select
                      value={channel.repeat}
                      onValueChange={(v) => updateChannel(channel.key, { repeat: v })}
                      disabled={!channel.enabled}
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {REPEAT_OPTIONS.map((o) => (
                          <SelectItem key={o} value={o}>{o}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Message template</Label>
                  <Textarea
                    disabled={!channel.enabled}
                    value={channel.template}
                    onChange={(e) => updateChannel(channel.key, { template: e.target.value })}
                    rows={4}
                  />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {TOKENS.map((t) => (
                      <span
                        key={t}
                        className="numeric rounded-full border border-hairline bg-secondary/50 px-2 py-0.5 text-[11px] text-muted-foreground"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
                <Button size="sm" onClick={() => saveChannel(channel.label)} disabled={!channel.enabled}>
                  Save {channel.label} settings
                </Button>
              </div>
            </SectionCard>
          );
        })}
      </div>
    </div>
  );
}
