import { createFileRoute } from "@tanstack/react-router";
import { CommunicationSettings } from "@/components/communication/CommunicationSettings";

export const Route = createFileRoute("/finance/communication-settings")({
  head: () => ({
    meta: [
      { title: "Communication Settings · Finance — SchoolPay Lite" },
      { name: "description", content: "Configure SMS, Email and WhatsApp reminder channels." },
    ],
  }),
  component: () => <CommunicationSettings />,
});
