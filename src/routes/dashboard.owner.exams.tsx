import { createFileRoute } from "@tanstack/react-router";
import { ExamManagement } from "@/routes/teacher.exams";

export const Route = createFileRoute("/dashboard/owner/exams")({
  head: () => ({ meta: [{ title: "Exams — SchoolPay Lite" }] }),
  component: () => <ExamManagement />,
});
