import { createFileRoute } from "@tanstack/react-router";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { DomainSetup } from "@/components/owner/DomainSetup";

export const Route = createFileRoute("/dashboard/owner/website-address")({
  head: () => ({ meta: [{ title: "Website address — SchoolPay Lite" }] }),
  component: () => (
    <>
      <PageHeader title="Website address" description="Where parents find your school online." />
      <DomainSetup />
    </>
  ),
});
