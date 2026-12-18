import { createFileRoute } from "@tanstack/react-router";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { StaffAiChat } from "@/components/staff/StaffAiChat";

export const Route = createFileRoute("/principal/ai-assistant")({
  head: () => ({ meta: [{ title: "AI Assistant — SchoolPay Lite" }] }),
  component: () => (
    <>
      <PageHeader
        title="AI Assistant"
        description="Draft letters, analyse attendance, results and fees, and plan your term — using your school's live data."
      />
      <StaffAiChat role="principal" />
    </>
  ),
});
