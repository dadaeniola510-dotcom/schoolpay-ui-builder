import { createFileRoute } from "@tanstack/react-router";

import { FlaggedReversals } from "@/components/superadmin/platform-pages";

export const Route = createFileRoute("/admin/reversals")({
  component: FlaggedReversals,
  head: () => ({ meta: [{ title: "Flagged Reversals — SchoolPay Lite Admin" }] }),
});
