import { createFileRoute, redirect } from "@tanstack/react-router";

// Finance staff no longer manage communication channels (owner and principal do).
export const Route = createFileRoute("/finance/communication-settings")({
  beforeLoad: () => {
    throw redirect({ to: "/finance" });
  },
});
