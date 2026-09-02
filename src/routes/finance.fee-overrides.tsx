import { createFileRoute } from "@tanstack/react-router";
import { FeeOverridesManager } from "@/components/finance/FeeOverridesManager";

export const Route = createFileRoute("/finance/fee-overrides")({
  head: () => ({
    meta: [
      { title: "Fee Overrides · Finance — SchoolPay Lite" },
      { name: "description", content: "Review and approve fee adjustments." },
    ],
  }),
  component: () => <FeeOverridesManager />,
});
