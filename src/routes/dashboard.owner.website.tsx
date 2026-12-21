import { createFileRoute } from "@tanstack/react-router";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { HomepageSettings } from "@/components/settings/HomepageSettings";

export const Route = createFileRoute("/dashboard/owner/website")({
  head: () => ({ meta: [{ title: "School website — SchoolPay Lite" }] }),
  component: OwnerWebsitePage,
});

function OwnerWebsitePage() {
  return (
    <div>
      <PageHeader
        title="School website"
        description="Fill this in once and your public website (home, about, admission, contact and portal pages) updates for everyone."
      />
      <HomepageSettings />
    </div>
  );
}
