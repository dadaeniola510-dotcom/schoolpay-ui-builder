import { createFileRoute } from "@tanstack/react-router";

import { SubscriptionPayments } from "@/components/superadmin/sections";

export const Route = createFileRoute("/admin/subscriptions")({
  component: SubscriptionPayments,
  head: () => ({
    meta: [
      { title: "Subscription Payments — SchoolPay Lite Admin" },
      { name: "description", content: "Confirm manual bank transfer payments from schools." },
    ],
  }),
});
