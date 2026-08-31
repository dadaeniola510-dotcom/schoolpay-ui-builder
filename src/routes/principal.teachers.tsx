import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { Copy, RefreshCw, Check, Users, Mail } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, DataToggleNote } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuth } from "@/lib/auth-context";
import {
  generateInviteCode,
  inviteLinkFor,
  useSchoolStaff,
} from "@/lib/supabase-data";

export const Route = createFileRoute("/principal/teachers")({
  head: () => ({
    meta: [
      { title: "Teachers — SchoolPay Lite" },
      { name: "description", content: "Invite teachers and manage their accounts." },
      { property: "og:title", content: "Teachers — SchoolPay Lite" },
      { property: "og:description", content: "Invite teachers and manage their accounts." },
    ],
  }),
  component: TeachersPage,
});

function TeachersPage() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: teachers, loading } = useSchoolStaff(schoolId, "teacher");

  const [inviteCode, setInviteCode] = useState(() => generateInviteCode("teacher"));

  const link = schoolId ? inviteLinkFor(inviteCode, schoolId) : "";

  function regenerate() {
    setInviteCode(generateInviteCode("teacher"));
    toast.success("New invite code generated");
  }

  function copyCode() {
    navigator.clipboard?.writeText(link || inviteCode).catch(() => {});
    toast.success("Invite link copied");
  }

  return (
    <div>
      <PageHeader title="Teachers" description="Invite new teachers to join your school on SchoolPay Lite." />

      <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
        <SectionCard
          title="Teacher invite"
          description="Share this link so teachers can create an account under your school."
        >
          <div className="flex items-center gap-2">
            <div className="numeric flex-1 truncate rounded-lg border border-hairline bg-secondary/40 px-3 py-2.5 text-base font-medium tracking-wider">
              {inviteCode}
            </div>
            <Button variant="outline" size="icon" onClick={copyCode} aria-label="Copy link">
              <Copy className="size-4" />
            </Button>
            <Button variant="outline" size="icon" onClick={regenerate} aria-label="Regenerate code">
              <RefreshCw className="size-4" />
            </Button>
          </div>
          {link ? (
            <p className="mt-2 break-all text-xs text-muted-foreground">{link}</p>
          ) : null}
          <DataToggleNote>
            Anyone with this link can sign up as a teacher for your school. Approvals are recorded
            in your staff list once their account is created.
          </DataToggleNote>
        </SectionCard>

        <SectionCard title="How invites work" description="The teacher invite lifecycle.">
          <ol className="space-y-3 text-sm text-muted-foreground">
            <li className="flex gap-2">
              <span className="rounded-full bg-gold-soft px-2 py-0.5 text-xs font-medium text-gold-foreground">1</span>
              Copy the invite link above and send it to your teacher.
            </li>
            <li className="flex gap-2">
              <span className="rounded-full bg-gold-soft px-2 py-0.5 text-xs font-medium text-gold-foreground">2</span>
              They set a password and their account is created with the Teacher role.
            </li>
            <li className="flex gap-2">
              <span className="rounded-full bg-gold-soft px-2 py-0.5 text-xs font-medium text-gold-foreground">3</span>
              They appear in the active teachers list below and can access the Teacher dashboard.
            </li>
          </ol>
        </SectionCard>
      </div>

      <div className="mt-6">
        <SectionCard title="Active teachers" description="All teachers at your school.">
          {loading ? (
            <div className="py-6 text-sm text-muted-foreground">Loading…</div>
          ) : !teachers || teachers.length === 0 ? (
            <EmptyState
              icon={Check}
              title="No teachers yet"
              description="Teachers you invite will be listed here once they create their account."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Phone</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {teachers.map((t) => (
                  <TableRow key={t.userId}>
                    <TableCell className="font-medium">{t.fullName ?? "—"}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {t.email ? (
                        <span className="inline-flex items-center gap-1">
                          <Mail className="size-3" /> {t.email}
                        </span>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{t.phone ?? "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
