import { createFileRoute } from "@tanstack/react-router";

import { PaymentSettings } from "@/components/superadmin/platform-pages";

export const Route = createFileRoute("/admin/payment-settings")({
  component: PaymentSettings,
  head: () => ({ meta: [{ title: "Payment Settings — SchoolPay Lite Admin" }] }),
});
