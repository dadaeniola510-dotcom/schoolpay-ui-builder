import { createFileRoute } from "@tanstack/react-router";

import { CampusManagement } from "@/components/owner/CampusManagement";
import { useAuth } from "@/lib/auth-context";

export const Route = createFileRoute("/dashboard/owner/campuses")({
  component: OwnerCampuses,
  head: () => ({
    meta: [
      { title: "Campuses — SchoolPay Lite" },
      {
        name: "description",
        content: "Manage your school's campuses. Add a second campus to enable multi-campus mode.",
      },
    ],
  }),
});

function OwnerCampuses() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? "";
  return <CampusManagement schoolId={schoolId} />;
}
