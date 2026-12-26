import { createFileRoute } from "@tanstack/react-router";

import { DashboardHome } from "@/components/superadmin/overview";

export const Route = createFileRoute("/admin/")({
  component: DashboardHome,
  head: () => ({
    meta: [
      { title: "Platform Dashboard — SchoolPay Lite Admin" },
      { name: "description", content: "Live platform totals, revenue and items needing attention." },
    ],
  }),
});
