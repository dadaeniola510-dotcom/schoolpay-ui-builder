import { Navigate, createFileRoute } from "@tanstack/react-router";

import { AiChat } from "@/components/student/ai/AiChat";
import { PageHeader } from "@/components/student/StudentShell";
import { useStudent } from "@/components/student/context";

export const Route = createFileRoute("/student/ai-assistant")({
  head: () => ({
    meta: [
      { title: "AI Study Assistant — SchoolPay Lite" },
      {
        name: "description",
        content:
          "Your personal AI tutor — ask questions, solve problems, research topics and understand your lessons. Built for Nigerian students (WAEC, NECO, JAMB, IGCSE, SAT).",
      },
      { property: "og:title", content: "AI Study Assistant — SchoolPay Lite" },
      {
        property: "og:description",
        content: "Ask questions, solve problems and revise with your personal AI tutor.",
      },
    ],
  }),
  component: AssistantPage,
});

function AssistantPage() {
  const { isLittle, loading } = useStudent();
  // Young pupils do not get the open-ended AI chat yet.
  if (!loading && isLittle) return <Navigate to="/student" />;
  return (
    <>
      <PageHeader
        title="AI Study Assistant"
        subtitle="Your personal AI tutor. Ask questions, solve problems, research topics and understand your lessons."
      />
      <AiChat />
    </>
  );
}
