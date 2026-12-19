import { createFileRoute } from "@tanstack/react-router";

import { CampusesOverviewPanel } from "@/components/dashboard/CampusesOverview";
import { PageHeader } from "@/components/dashboard/DashboardShell";

export const Route = createFileRoute("/dashboard/owner/campuses-overview")({
  head: () => ({ meta: [{ title: "Campuses Overview — SchoolPay Lite" }] }),
  component: () => (
    <>
      <PageHeader title="Campuses Overview" description="See how each campus and its principal is doing, side by side." />
      <CampusesOverviewPanel />
    </>
  ),
});
