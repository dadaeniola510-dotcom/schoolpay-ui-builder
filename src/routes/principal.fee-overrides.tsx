import { createFileRoute } from "@tanstack/react-router";
import { FeeOverridesManager } from "@/components/finance/FeeOverridesManager";

export const Route = createFileRoute("/principal/fee-overrides")({
  head: () => ({
    meta: [
      { title: "Fee Overrides — SchoolPay Lite" },
      { name: "description", content: "Review and approve fee adjustments for individual pupils." },
    ],
  }),
  component: () => <FeeOverridesManager />,
});
