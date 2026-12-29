import { createFileRoute } from "@tanstack/react-router";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { MessagingHub } from "@/components/messaging/MessagingHub";

export const Route = createFileRoute("/dashboard/owner/messages")({
  head: () => ({ meta: [{ title: "SMS & Credits — SchoolPay Lite" }] }),
  component: () => (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="SMS & credits" description="Top up message credits, send SMS to parents and choose which automatic messages cost credits." />
      <MessagingHub callbackPath="/dashboard/owner/messages" />
    </div>
  ),
});
