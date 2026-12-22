import { createFileRoute } from "@tanstack/react-router";

import { SubscriptionPaymentPage } from "./principal.subscription-payment";

export const Route = createFileRoute("/finance/licence-fees")({
  head: () => ({ meta: [{ title: "School costs — SchoolPay Lite" }] }),
  component: () => <SubscriptionPaymentPage readOnly />,
});
