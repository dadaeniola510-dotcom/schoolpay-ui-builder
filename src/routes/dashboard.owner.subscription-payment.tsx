import { createFileRoute } from "@tanstack/react-router";

import { SubscriptionPaymentPage } from "./principal.subscription-payment";

export const Route = createFileRoute("/dashboard/owner/subscription-payment")({
  head: () => ({
    meta: [
      { title: "Subscription & Payment — SchoolPay Lite" },
      {
        name: "description",
        content: "Activate or upgrade your SchoolPay Lite subscription via Paystack.",
      },
    ],
  }),
  component: SubscriptionPaymentPage,
});
