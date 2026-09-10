import { createFileRoute } from "@tanstack/react-router";
import { CommunicationSettings } from "@/components/communication/CommunicationSettings";

export const Route = createFileRoute("/principal/communication-settings")({
  head: () => ({
    meta: [
      { title: "Communication Settings — SchoolPay Lite" },
      { name: "description", content: "Configure SMS, Email and WhatsApp reminder channels." },
    ],
  }),
  component: () => <CommunicationSettings />,
});
