import { createFileRoute, Navigate } from "@tanstack/react-router";


export const Route = createFileRoute("/principal/campuses-overview")({
  head: () => ({ meta: [{ title: "Campuses Overview — SchoolPay Lite" }] }),
  // Owner-only now; principals are sent to their own dashboard.
  component: () => <Navigate to="/principal" replace />,
});
