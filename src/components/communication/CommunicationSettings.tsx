/**
 * Communication settings — SMS / Email / WhatsApp configuration with real
 * (server-side) connection tests. A channel is only shown as "Connected"
 * after its test actually succeeds. Secrets are masked; they never appear in
 * the page source.
 */
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, CheckCircle2, XCircle, MessageSquare, Mail, MessageCircle } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, Pill } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/lib/auth-context";
import {
  getSmsConfigServer, saveSmsConfigServer, testSmsConnectionServer,
  getEmailConfigServer, saveEmailConfigServer, testEmailConnectionServer, sendTestEmailServer,
  getWhatsappConfigServer, saveWhatsappConfigServer, testWhatsappConnectionServer,
} from "@/lib/communication-config.server";

function StatusBadge({ connected }: { connected: boolean | null }) {
  if (connected === null) return <Pill tone="slate">Not configured</Pill>;
  return connected ? <Pill tone="emerald"><CheckCircle2 className="size-3" /> Connected</Pill> : <Pill tone="danger"><XCircle className="size-3" /> Not connected</Pill>;
}

function useLoader<T>(load: () => Promise<any>): [T | null, () => void] {
  const [data, setData] = useState<T | null>(null);
  const reload = () => { load().then((r) => { if (r.ok) setData(r.config ?? r.status ?? r); }); };
  useEffect(() => { reload(); /* eslint-disable-next-line */ }, []);
  return [data, reload];
}

function SmsTab({ schoolId }: { schoolId: string }) {
  const [cfg, reload] = useLoader(() => getSmsConfigServer({ data: { schoolId } }));
  const [provider, setProvider] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [senderId, setSenderId] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    if (cfg) { setProvider(cfg.provider ?? ""); setSenderId(cfg.senderId ?? ""); setBaseUrl(cfg.baseUrl ?? ""); }
  }, [cfg]);

  async function save() {
    setBusy(true);
    const r = await saveSmsConfigServer({ data: { schoolId, provider, apiKey, senderId, baseUrl } });
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    toast.success("SMS settings saved");
    setApiKey("");
    reload();
  }
  async function test() {
    setTesting(true);
    const r = await testSmsConnectionServer({ data: { schoolId } });
    setTesting(false);
    if (!r.ok) return toast.error(r.error);
    toast.success("SMS connection test passed");
    reload();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">Provider details are stored securely on the server.</p>
        <StatusBadge connected={cfg?.connected ?? null} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5"><Label>SMS Provider</Label><Input value={provider} onChange={(e) => setProvider(e.target.value)} placeholder="e.g. Termii, BulkSMS" /></div>
        <div className="space-y-1.5"><Label>Sender ID</Label><Input value={senderId} onChange={(e) => setSenderId(e.target.value)} placeholder="e.g. SCHLPAY" /></div>
        <div className="space-y-1.5"><Label>API Key{cfg?.apiKeyMasked ? ` (saved: ${cfg.apiKeyMasked})` : ""}</Label><Input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder={cfg?.apiKeyMasked ? "••••••••  (enter new to replace)" : "Enter API key"} /></div>
        <div className="space-y-1.5"><Label>Provider Base URL</Label><Input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://api.yoursmsprovider.com" /></div>
      </div>
      <div className="flex gap-2">
        <Button onClick={save} disabled={busy}>{busy ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null} Save</Button>
        <Button variant="outline" onClick={test} disabled={testing}>{testing ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null} Test Connection</Button>
      </div>
    </div>
  );
}

function EmailTab({ schoolId }: { schoolId: string }) {
  const [cfg, reload] = useLoader(() => getEmailConfigServer({ data: { schoolId } }));
  const [provider, setProvider] = useState("");
  const [smtpHost, setSmtpHost] = useState("");
  const [smtpPort, setSmtpPort] = useState("587");
  const [smtpUser, setSmtpUser] = useState("");
  const [smtpPassword, setSmtpPassword] = useState("");
  const [fromAddress, setFromAddress] = useState("");
  const [testTo, setTestTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (cfg) {
      setProvider(cfg.provider ?? ""); setSmtpHost(cfg.smtpHost ?? ""); setSmtpPort(String(cfg.smtpPort ?? 587));
      setSmtpUser(cfg.smtpUser ?? ""); setFromAddress(cfg.fromAddress ?? "");
    }
  }, [cfg]);

  async function save() {
    setBusy(true);
    const r = await saveEmailConfigServer({ data: { schoolId, provider, smtpHost, smtpPort: Number(smtpPort), smtpUser, smtpPassword, fromAddress } });
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    toast.success("Email settings saved"); setSmtpPassword(""); reload();
  }
  async function test() {
    setTesting(true);
    const r = await testEmailConnectionServer({ data: { schoolId } });
    setTesting(false);
    if (!r.ok) return toast.error(r.error);
    toast.success("Email connection verified"); reload();
  }
  async function sendTest() {
    if (!testTo) return toast.error("Enter a recipient email");
    setSending(true);
    const r = await sendTestEmailServer({ data: { schoolId, to: testTo } });
    setSending(false);
    if (!r.ok) return toast.error(r.error);
    toast.success("Test email sent");
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">SMTP credentials are stored securely on the server.</p>
        <StatusBadge connected={cfg?.connected ?? null} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5"><Label>Provider / Service</Label><Input value={provider} onChange={(e) => setProvider(e.target.value)} placeholder="e.g. Gmail, Mailgun, SendGrid" /></div>
        <div className="space-y-1.5"><Label>From Address</Label><Input value={fromAddress} onChange={(e) => setFromAddress(e.target.value)} placeholder="no-reply@school.edu.ng" /></div>
        <div className="space-y-1.5"><Label>SMTP Host</Label><Input value={smtpHost} onChange={(e) => setSmtpHost(e.target.value)} placeholder="smtp.gmail.com" /></div>
        <div className="space-y-1.5"><Label>SMTP Port</Label><Input type="number" value={smtpPort} onChange={(e) => setSmtpPort(e.target.value)} placeholder="587" /></div>
        <div className="space-y-1.5"><Label>SMTP User</Label><Input value={smtpUser} onChange={(e) => setSmtpUser(e.target.value)} placeholder="username" /></div>
        <div className="space-y-1.5"><Label>Password{cfg?.passwordMasked ? ` (saved: ${cfg.passwordMasked})` : ""}</Label><Input type="password" value={smtpPassword} onChange={(e) => setSmtpPassword(e.target.value)} placeholder={cfg?.passwordMasked ? "••••••••  (enter new to replace)" : "Enter password"} /></div>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <div className="space-y-1.5"><Label>Send test email to</Label><Input type="email" value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="you@example.com" className="w-64" /></div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={save} disabled={busy}>{busy ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null} Save</Button>
        <Button variant="outline" onClick={test} disabled={testing}>{testing ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null} Test Connection</Button>
        <Button variant="outline" onClick={sendTest} disabled={sending}>{sending ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null} Send Test Email</Button>
      </div>
    </div>
  );
}

function WhatsappTab({ schoolId }: { schoolId: string }) {
  const [cfg, reload] = useLoader(() => getWhatsappConfigServer({ data: { schoolId } }));
  const [provider, setProvider] = useState("WhatsApp Cloud API");
  const [apiKey, setApiKey] = useState("");
  const [phoneId, setPhoneId] = useState("");
  const [businessId, setBusinessId] = useState("");
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    if (cfg) { setProvider(cfg.provider ?? "WhatsApp Cloud API"); setPhoneId(cfg.phoneId ?? ""); setBusinessId(cfg.businessId ?? ""); }
  }, [cfg]);

  async function save() {
    setBusy(true);
    const r = await saveWhatsappConfigServer({ data: { schoolId, provider, apiKey, phoneId, businessId } });
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    toast.success("WhatsApp settings saved"); setApiKey(""); reload();
  }
  async function test() {
    setTesting(true);
    const r = await testWhatsappConnectionServer({ data: { schoolId } });
    setTesting(false);
    if (!r.ok) return toast.error(r.error);
    toast.success("WhatsApp connection verified"); reload();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">Uses the WhatsApp Cloud API (Meta). Credentials are stored securely on the server.</p>
        <StatusBadge connected={cfg?.connected ?? null} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5"><Label>Provider</Label><Input value={provider} onChange={(e) => setProvider(e.target.value)} /></div>
        <div className="space-y-1.5"><Label>Phone Number ID</Label><Input value={phoneId} onChange={(e) => setPhoneId(e.target.value)} placeholder="From Meta App dashboard" /></div>
        <div className="space-y-1.5"><Label>WhatsApp Business ID</Label><Input value={businessId} onChange={(e) => setBusinessId(e.target.value)} placeholder="Optional" /></div>
        <div className="space-y-1.5"><Label>Access Token{cfg?.apiKeyMasked ? ` (saved: ${cfg.apiKeyMasked})` : ""}</Label><Input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder={cfg?.apiKeyMasked ? "••••••••  (enter new to replace)" : "System user access token"} /></div>
      </div>
      <div className="flex gap-2">
        <Button onClick={save} disabled={busy}>{busy ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null} Save</Button>
        <Button variant="outline" onClick={test} disabled={testing}>{testing ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null} Test Connection</Button>
      </div>
    </div>
  );
}

export function CommunicationSettings() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? "";
  return (
    <div>
      <PageHeader title="Communication Settings" description="Configure SMS, Email and WhatsApp. A channel only shows as connected after a real test passes." />
      <Tabs defaultValue="sms">
        <TabsList>
          <TabsTrigger value="sms"><MessageSquare className="mr-1.5 size-3.5" /> SMS</TabsTrigger>
          <TabsTrigger value="email"><Mail className="mr-1.5 size-3.5" /> Email</TabsTrigger>
          <TabsTrigger value="whatsapp"><MessageCircle className="mr-1.5 size-3.5" /> WhatsApp</TabsTrigger>
        </TabsList>
        <TabsContent value="sms" className="mt-5"><SectionCard title="SMS"><SmsTab schoolId={schoolId} /></SectionCard></TabsContent>
        <TabsContent value="email" className="mt-5"><SectionCard title="Email"><EmailTab schoolId={schoolId} /></SectionCard></TabsContent>
        <TabsContent value="whatsapp" className="mt-5"><SectionCard title="WhatsApp"><WhatsappTab schoolId={schoolId} /></SectionCard></TabsContent>
      </Tabs>
    </div>
  );
}
