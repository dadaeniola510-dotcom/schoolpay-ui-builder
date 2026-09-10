import { createFileRoute } from "@tanstack/react-router";

import { ClassesManager } from "@/components/dashboard/ClassesManager";

export const Route = createFileRoute("/principal/classes")({
  head: () => ({
    meta: [
      { title: "Classes — SchoolPay Lite" },
      {
        name: "description",
        content: "Create and manage classes for your school.",
      },
      { property: "og:title", content: "Classes — SchoolPay Lite" },
      {
        property: "og:description",
        content: "Create and manage classes for your school.",
      },
    ],
  }),
  component: ClassesPage,
});

function ClassesPage() {
  return <ClassesManager />;
}
