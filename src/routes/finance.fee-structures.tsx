import { createFileRoute } from "@tanstack/react-router";
import { FeeStructuresManager } from "@/components/finance/FeeStructuresManager";

export const Route = createFileRoute("/finance/fee-structures")({
  head: () => ({
    meta: [
      { title: "Fee Structures · Finance — SchoolPay Lite" },
      { name: "description", content: "Create and edit per-class fee structures." },
    ],
  }),
  component: () => <FeeStructuresManager />,
});
