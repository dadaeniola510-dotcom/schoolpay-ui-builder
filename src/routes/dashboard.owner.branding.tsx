import { createFileRoute } from "@tanstack/react-router";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { BrandingSettings } from "@/components/owner/BrandingSettings";
import { Toaster } from "@/components/ui/sonner";

export const Route = createFileRoute("/dashboard/owner/branding")({
  head: () => ({
    meta: [
      { title: "Branding — SchoolPay Lite" },
      { name: "description", content: "Customise your school's logo, colours and portal branding." },
    ],
  }),
  component: BrandingPage,
});

function BrandingPage() {
  return (
    <div>
      <PageHeader
        title="School branding"
        description="White-label your portal with your school's name, logo and colours."
      />
      <BrandingSettings />
      <Toaster />
    </div>
  );
}
