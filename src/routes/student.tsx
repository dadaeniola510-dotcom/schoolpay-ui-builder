import { Outlet, createFileRoute } from "@tanstack/react-router";

import { StudentShell } from "@/components/student/StudentShell";
import { RoleGuard } from "@/components/dashboard/RoleGuard";

export const Route = createFileRoute("/student")({
  component: StudentLayout,
});

function StudentLayout() {
  return (
    <RoleGuard allowed={["student"]} loginPath="/login">
      <StudentShell>
        <Outlet />
      </StudentShell>
    </RoleGuard>
  );
}
