import { createFileRoute } from "@tanstack/react-router";
import { ExamManagement } from "@/routes/teacher.exams";

export const Route = createFileRoute("/principal/exams")({
  head: () => ({ meta: [{ title: "Exams — SchoolPay Lite" }] }),
  component: () => <ExamManagement />,
});
