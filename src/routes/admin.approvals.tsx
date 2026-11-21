import { createFileRoute } from "@tanstack/react-router";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { PendingApprovals } from "@/components/superadmin/sections";

// This page now uses the same live approval queue as the Super Admin dashboard.
// (It previously ran on in-memory sample data, so approving a school here had no
// real effect.) Approve / provisional / reject all go through approve.server.ts.
export const Route = createFileRoute("/admin/approvals")({
  head: () => ({
    meta: [
      { title: "Pending Approvals — SchoolPay Lite Admin" },
      { name: "description", content: "Review schools waiting for approval." },
      { property: "og:title", content: "Pending Approvals — SchoolPay Lite Admin" },
    ],
  }),
  component: AdminApprovalsPage,
});

function AdminApprovalsPage() {
  return (
    <>
      <PageHeader
        title="Pending Approvals"
        description="Review schools that have registered and are waiting to be approved."
      />
      <PendingApprovals />
    </>
  );
}
