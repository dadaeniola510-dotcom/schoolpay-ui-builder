/**
 * WhatsApp Integration settings page — professional UI for connecting the
 * school's WhatsApp Business Cloud API account.
 *
 * The access token is entered once, sent to the server via a server function,
 * stored encrypted in the database, and never returned to the browser. The UI
 * only shows a masked token and a live connection status.
 */
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Loader2,
  MessageCircle,
  ShieldCheck,
  Send,
  Plug,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ExternalLink,
  Info,
} from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, Pill } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { useAuth } from "@/lib/auth-context";
import {
  getWhatsAppStatusServer,
  connectWhatsAppServer,
  sendTestWhatsAppServer,
  disconnectWhatsAppServer,
  type WhatsAppStatus,
  type WhatsAppConnectionState,
} from "@/lib/whatsapp.server";

/* ------------------------------------------------------------------ */
/* Status badge                                                        */
/* ------------------------------------------------------------------ */

function StatusBadge({ status }: { status: WhatsAppStatus | null }) {
  if (!status) return <Pill tone="slate">Loading…</Pill>;

  const config: Record<
    WhatsAppConnectionState,
    { tone: "emerald" | "slate" | "danger" | "gold"; icon: typeof CheckCircle2; label: string }
  > = {
    connected: { tone: "emerald", icon: CheckCircle2, label: "Connected" },
    not_connected: { tone: "slate", icon: XCircle, label: "Not connected" },
    invalid_credentials: { tone: "danger", icon: AlertTriangle, label: "Invalid credentials" },
    token_expired: { tone: "danger", icon: AlertTriangle, label: "Token expired" },
    api_error: { tone: "gold", icon: AlertTriangle, label: "WhatsApp API error" },
  };

  const c = config[status.state];
  const Icon = c.icon;
  return (
    <Pill tone={c.tone}>
      <Icon className="size-3" /> {c.label}
    </Pill>
  );
}

/* ------------------------------------------------------------------ */
/* Main component                                                      */
/* ------------------------------------------------------------------ */

export function WhatsAppIntegration({ embedded = false }: { embedded?: boolean } = {}) {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? "";

  const [status, setStatus] = useState<WhatsAppStatus | null>(null);
  const [loading, setLoading] = useState(true);

  // Form fields
  const [accessToken, setAccessToken] = useState("");
  const [phoneNumberId, setPhoneNumberId] = useState("");
  const [businessAccountId, setBusinessAccountId] = useState("");

  // Test message
  const [testPhone, setTestPhone] = useState("");

  // Busy states
  const [connecting, setConnecting] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);

  async function reload() {
    setLoading(true);
    const r = await getWhatsAppStatusServer({ data: { schoolId } });
    setLoading(false);
    if (r.ok) {
      setStatus(r.status);
      // Pre-fill non-secret fields from existing config
      if (r.status.phoneNumberId) setPhoneNumberId(r.status.phoneNumberId);
      if (r.status.businessId) setBusinessAccountId(r.status.businessId);
    } else {
      toast.error(r.error);
    }
  }

  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schoolId]);

  async function connect() {
    if (!phoneNumberId.trim()) { toast.error("Phone Number ID is required."); return; }
    if (!accessToken.trim() && !isConnected) { toast.error("Access Token is required."); return; }
    setConnecting(true);
    const r = await connectWhatsAppServer({
      data: {
        schoolId,
        accessToken: accessToken.trim(),
        phoneNumberId: phoneNumberId.trim(),
        businessAccountId: businessAccountId.trim(),
      },
    });
    setConnecting(false);
    if (!r.ok) {
      toast.error(r.error);
      reload(); // refresh status to show the error state
      return;
    }
    toast.success(
      r.displayPhone
        ? `WhatsApp connected — verified phone: ${r.displayPhone}`
        : "WhatsApp connected and credentials verified.",
    );
    setAccessToken(""); // clear the token field — it's saved on the server
    reload();
  }

  async function sendTest() {
    if (!testPhone.trim()) { toast.error("Enter a recipient phone number."); return; }
    setSendingTest(true);
    const r = await sendTestWhatsAppServer({
      data: { schoolId, recipientPhone: testPhone.trim() },
    });
    setSendingTest(false);
    if (!r.ok) { toast.error(r.error); return; }
    toast.success("Test message sent! Check the recipient's WhatsApp.");
  }

  async function disconnect() {
    setDisconnecting(true);
    const r = await disconnectWhatsAppServer({ data: { schoolId } });
    setDisconnecting(false);
    if (!r.ok) { toast.error(r.error); return; }
    toast.success("WhatsApp disconnected.");
    setTestPhone("");
    reload();
  }

  const isConnected = status?.state === "connected";
  const hasConfig = status?.phoneNumberId || accessToken || phoneNumberId;

  return (
    <div>
      {embedded ? null : (
      <PageHeader
        title="WhatsApp Integration"
        description="Connect your school's WhatsApp Business Cloud API to send fee reminders, payment confirmations, and announcements to parents."
        actions={loading ? undefined : <StatusBadge status={status} />}
      />
      )}

      {loading ? (
        <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading WhatsApp status…
        </div>
      ) : (
        <div className="space-y-6">
          {/* Status panel */}
          {isConnected && status ? (
            <SectionCard
              title="Connection Details"
              description="Your WhatsApp Business API is active and verified."
              actions={<Pill tone="emerald"><CheckCircle2 className="size-3" /> Connected</Pill>}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">WhatsApp Phone Number</p>
                  <p className="mt-0.5 text-sm font-medium">{status.displayPhone ?? "—"}</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Phone Number ID</p>
                  <p className="mt-0.5 text-sm font-medium font-mono">{status.phoneNumberId ?? "—"}</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Business Account ID</p>
                  <p className="mt-0.5 text-sm font-medium font-mono">{status.businessId ?? "—"}</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Quality Rating</p>
                  <p className="mt-0.5 text-sm font-medium capitalize">{status.qualityRating ?? "—"}</p>
                </div>
              </div>
            </SectionCard>
          ) : null}

          {/* Error banner */}
          {status && !isConnected && status.state !== "not_connected" && status.errorMessage ? (
            <div className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
              <div>
                <p className="text-sm font-medium text-destructive">
                  {status.state === "token_expired" ? "Access token expired or invalid" : status.state === "invalid_credentials" ? "Invalid credentials" : "WhatsApp API error"}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{status.errorMessage}</p>
              </div>
            </div>
          ) : null}

          {/* Credentials form — always editable so stale credentials
              can be corrected without disconnecting first */}
            <SectionCard
              title={isConnected ? "Update credentials" : "Connect WhatsApp Business API"}
              description="Enter your Meta WhatsApp credentials below. The access token is sent securely to the server and never exposed to the browser."
            >
              <div className="space-y-4">
                {/* Setup guide */}
                <div className="flex items-start gap-3 rounded-lg border border-hairline bg-secondary/30 p-4">
                  <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <div className="text-xs text-muted-foreground">
                    <p className="font-medium text-foreground">Where to find your credentials</p>
                    <ol className="mt-1.5 space-y-1">
                      <li>1. Go to <a href="https://developers.facebook.com/apps" target="_blank" rel="noopener noreferrer" className="text-blue-600 underline inline-flex items-center gap-0.5">Meta for Developers <ExternalLink className="size-3" /></a> and open your WhatsApp app.</li>
                      <li>2. <strong>Phone Number ID</strong>: App Dashboard → WhatsApp → API Setup → Phone Number ID.</li>
                      <li>3. <strong>WhatsApp Business Account ID</strong>: App Dashboard → WhatsApp → Business Account ID (shown in Settings).</li>
                      <li>4. <strong>Access Token</strong>: System Users → create a system user → generate a permanent access token with WhatsApp permissions.</li>
                    </ol>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="wa-phone-id">Phone Number ID</Label>
                    <Input
                      id="wa-phone-id"
                      value={phoneNumberId}
                      onChange={(e) => setPhoneNumberId(e.target.value)}
                      placeholder="e.g. 106123456789012"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="wa-biz-id">WhatsApp Business Account ID</Label>
                    <Input
                      id="wa-biz-id"
                      value={businessAccountId}
                      onChange={(e) => setBusinessAccountId(e.target.value)}
                      placeholder="e.g. 123456789012345"
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="wa-token">Access Token</Label>
                    <Input
                      id="wa-token"
                      type="password"
                      value={accessToken}
                      onChange={(e) => setAccessToken(e.target.value)}
                      placeholder={isConnected ? "Leave blank to keep the current token" : "Paste your Meta system user access token"}
                    />
                    <p className="text-xs text-muted-foreground">
                      {isConnected
                        ? "Leave blank to keep your current token — enter a new one only to replace it. Tokens are encrypted at rest and never shown again after saving."
                        : "Your token is encrypted at rest and never shown again after saving."}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button onClick={connect} disabled={connecting}>
                    {connecting ? (
                      <>
                        <Loader2 className="mr-1.5 size-4 animate-spin" /> Validating…
                      </>
                    ) : (
                      <>
                        <MessageCircle className="mr-1.5 size-4" /> {isConnected ? "Update & Reconnect" : "Connect WhatsApp"}
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </SectionCard>

          {/* Test message */}
          {isConnected ? (
            <SectionCard
              title="Send Test Message"
              description="Send a test WhatsApp message to verify the connection works end-to-end."
            >
              <div className="space-y-4">
                <div className="flex flex-wrap items-end gap-2">
                  <div className="space-y-1.5 flex-1 min-w-[200px]">
                    <Label htmlFor="wa-test-phone">Recipient phone number</Label>
                    <Input
                      id="wa-test-phone"
                      inputMode="tel"
                      value={testPhone}
                      onChange={(e) => setTestPhone(e.target.value)}
                      placeholder="e.g. 0803 123 4567"
                    />
                  </div>
                  <Button onClick={sendTest} disabled={sendingTest}>
                    {sendingTest ? (
                      <>
                        <Loader2 className="mr-1.5 size-4 animate-spin" /> Sending…
                      </>
                    ) : (
                      <>
                        <Send className="mr-1.5 size-4" /> Send Test Message
                      </>
                    )}
                  </Button>
                </div>
                <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                  <Info className="mt-0.5 size-3.5 shrink-0" />
                  The recipient must have an active WhatsApp account. Meta's free-form messaging window
                  requires the recipient to have messaged your business number in the last 24 hours.
                </p>
              </div>
            </SectionCard>
          ) : null}

          {/* Disconnect */}
          {hasConfig && isConnected ? (
            <SectionCard title="Manage Connection" description="Disconnect the WhatsApp integration. You can reconnect at any time.">
              <ConfirmButton
                variant="destructive"
                onConfirm={disconnect}
                busy={disconnecting}
                busyLabel="Disconnecting…"
                confirmLabel="Click again to disconnect"
              >
                <Plug className="mr-1.5 size-4" /> Disconnect WhatsApp
              </ConfirmButton>
            </SectionCard>
          ) : null}

          {/* Security note */}
          <div className="flex items-start gap-3 rounded-lg border border-hairline bg-secondary/20 p-4">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald" />
            <p className="text-xs text-muted-foreground">
              Your access token is stored securely in the database and only accessed server-side to send
              WhatsApp messages. It is never included in API responses, browser requests, or logs visible
              to non-admin users. School principals and owners can manage this integration.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
