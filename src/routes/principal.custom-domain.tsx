import { createFileRoute } from "@tanstack/react-router";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { DomainSetup } from "@/components/owner/DomainSetup";

export const Route = createFileRoute("/principal/custom-domain")({
  head: () => ({
    meta: [
      { title: "Website address — SchoolPay Lite" },
      { name: "description", content: "Your free school website address, or connect your own domain." },
    ],
  }),
  component: () => (
    <>
      <PageHeader title="Website address" description="Where parents find your school online." />
      <DomainSetup />
    </>
  ),
});
