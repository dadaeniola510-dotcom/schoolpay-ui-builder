import { createFileRoute } from "@tanstack/react-router";

import { SharedLibrary } from "@/components/superadmin/sections";

export const Route = createFileRoute("/admin/library")({
  component: SharedLibrary,
  head: () => ({
    meta: [
      { title: "Shared Library — SchoolPay Lite Admin" },
      { name: "description", content: "Notes and past questions shared with every school." },
    ],
  }),
});
