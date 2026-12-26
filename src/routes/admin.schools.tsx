import { createFileRoute } from "@tanstack/react-router";

import { AllSchools } from "@/components/superadmin/sections";

export const Route = createFileRoute("/admin/schools")({
  component: AllSchools,
  head: () => ({
    meta: [
      { title: "All Schools — SchoolPay Lite Admin" },
      { name: "description", content: "Every school on SchoolPay Lite: size, licence, credits and status." },
    ],
  }),
});
