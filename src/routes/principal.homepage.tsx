import { createFileRoute } from "@tanstack/react-router";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { HomepageSettings } from "@/components/settings/HomepageSettings";

export const Route = createFileRoute("/principal/homepage")({
  head: () => ({
    meta: [
      { title: "Homepage — SchoolPay Lite" },
      {
        name: "description",
        content: "Customise your school's public homepage — branding, photos and contact details.",
      },
      { property: "og:title", content: "Homepage — SchoolPay Lite" },
      {
        property: "og:description",
        content: "Customise your school's public homepage — branding, photos and contact details.",
      },
    ],
  }),
  component: PrincipalHomepagePage,
});

function PrincipalHomepagePage() {
  return (
    <div>
      <PageHeader
        title="Homepage"
        description="Your school's public page — branding, photos and contact details. Changes appear at /s/your-school-slug."
      />
      <HomepageSettings />
    </div>
  );
}
