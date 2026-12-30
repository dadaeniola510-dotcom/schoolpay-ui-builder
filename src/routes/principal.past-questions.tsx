import { createFileRoute } from "@tanstack/react-router";

import { PaperManager } from "@/components/pastpapers/PaperManager";

export const Route = createFileRoute("/principal/past-questions")({
  head: () => ({ meta: [{ title: "Past Questions — SchoolPay Lite" }] }),
  component: () => <PaperManager scope="school" />,
});
