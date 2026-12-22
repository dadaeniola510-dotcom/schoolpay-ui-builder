import { createFileRoute, Navigate } from "@tanstack/react-router";

// Merged into one page: Messages & Reminders.
export const Route = createFileRoute("/principal/communication-settings")({
  component: () => <Navigate to="/principal/messages" replace />,
});
