import { createFileRoute } from "@tanstack/react-router";
import { WhatsAppIntegration } from "@/components/settings/WhatsAppIntegration";

export const Route = createFileRoute("/principal/whatsapp")({
  head: () => ({
    meta: [
      { title: "WhatsApp Integration — SchoolPay Lite" },
      { name: "description", content: "Connect your school's WhatsApp Business Cloud API for fee reminders, payment confirmations, and announcements." },
      { property: "og:title", content: "WhatsApp Integration — SchoolPay Lite" },
      { property: "og:description", content: "Connect your school's WhatsApp Business Cloud API for fee reminders, payment confirmations, and announcements." },
    ],
  }),
  component: () => <WhatsAppIntegration />,
});
