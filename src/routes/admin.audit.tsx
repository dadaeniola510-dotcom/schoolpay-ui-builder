import { createFileRoute } from "@tanstack/react-router";

import { AuditLog } from "@/components/superadmin/sections";

export const Route = createFileRoute("/admin/audit")({
  component: AuditLog,
  head: () => ({ meta: [{ title: "Audit Log — SchoolPay Lite Admin" }] }),
});
