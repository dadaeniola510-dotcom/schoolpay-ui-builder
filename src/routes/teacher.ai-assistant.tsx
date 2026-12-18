import { createFileRoute } from "@tanstack/react-router";

import { PageHeader } from "@/components/teacher/Shell";
import { StaffAiChat } from "@/components/staff/StaffAiChat";

export const Route = createFileRoute("/teacher/ai-assistant")({
  head: () => ({ meta: [{ title: "AI Assistant — SchoolPay Lite" }] }),
  component: () => (
    <>
      <PageHeader
        title="AI Assistant"
        description="Lesson plans, test questions, report comments and parent messages — plus insight into your own class."
      />
      <StaffAiChat role="teacher" />
    </>
  ),
});
