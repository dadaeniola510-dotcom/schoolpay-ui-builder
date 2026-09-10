import { createFileRoute } from "@tanstack/react-router";
import { FeeStructuresManager } from "@/components/finance/FeeStructuresManager";

export const Route = createFileRoute("/principal/fee-structures")({
  head: () => ({
    meta: [
      { title: "Fee Structures — SchoolPay Lite" },
      { name: "description", content: "Build per-class, per-term fee structures with line items and partial payment rules." },
    ],
  }),
  component: () => <FeeStructuresManager />,
});
