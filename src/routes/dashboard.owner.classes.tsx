import { createFileRoute } from "@tanstack/react-router";

import { ClassesManager } from "@/components/dashboard/ClassesManager";

export const Route = createFileRoute("/dashboard/owner/classes")({
  head: () => ({
    meta: [
      { title: "Classes — SchoolPay Lite" },
      {
        name: "description",
        content: "Create and manage classes across all campuses.",
      },
      { property: "og:title", content: "Classes — SchoolPay Lite" },
      {
        property: "og:description",
        content: "Create and manage classes across all campuses.",
      },
    ],
  }),
  component: ClassesPage,
});

function ClassesPage() {
  return <ClassesManager />;
}
