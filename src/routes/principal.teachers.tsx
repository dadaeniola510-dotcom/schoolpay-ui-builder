import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { Copy, RefreshCw, Check, X, Star, Trash2, Plus } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, Pill, DataToggleNote } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  ACTIVE_TEACHERS,
  PENDING_TEACHERS,
  CLASSES,
  DEFAULT_SUBJECTS,
  type Teacher,
  type PendingTeacher,
} from "@/lib/mock/principal";

export const Route = createFileRoute("/principal/teachers")({
  head: () => ({
    meta: [
      { title: "Teachers — SchoolPay Lite" },
      { name: "description", content: "Invite, approve and assign teachers to classes and subjects." },
      { property: "og:title", content: "Teachers — SchoolPay Lite" },
      { property: "og:description", content: "Invite, approve and assign teachers to classes and subjects." },
    ],
  }),
  component: TeachersPage,
});

function TeachersPage() {
  const [inviteCode, setInviteCode] = useState("TCH-4H9K-22XQ");
  const [pending, setPending] = useState<PendingTeacher[]>(PENDING_TEACHERS);
  const [teachers, setTeachers] = useState<Teacher[]>(ACTIVE_TEACHERS);
  const [hasData, setHasData] = useState(true);
  const [newClass, setNewClass] = useState<string>(CLASSES[0] ?? "");
  const [newSubject, setNewSubject] = useState<string>(DEFAULT_SUBJECTS[0] ?? "");

  const [assignFor, setAssignFor] = useState<string | null>(null);

  function regenerate() {
    const code = `TCH-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.random()
      .toString(36)
      .slice(2, 6)
      .toUpperCase()}`;
    setInviteCode(code);
    toast.success("New invite code generated");
  }

  function copyCode() {
    navigator.clipboard?.writeText(inviteCode).catch(() => {});
    toast.success("Invite code copied");
  }

  function approve(t: PendingTeacher) {
    setPending((p) => p.filter((x) => x.id !== t.id));
    setTeachers((list) => [...list, { id: t.id, name: t.name, email: t.email, assignments: [] }]);
    toast.success(`${t.name} approved as a teacher`);
  }

  function decline(t: PendingTeacher) {
    setPending((p) => p.filter((x) => x.id !== t.id));
    toast("Request declined", { description: t.name });
  }

  function addAssignment(teacherId: string) {
    setTeachers((list) =>
      list.map((t) =>
        t.id === teacherId
          ? {
              ...t,
              assignments: [
                ...t.assignments,
                { className: newClass, subject: newSubject, classTeacher: false },
              ],
            }
          : t,
      ),
    );
    toast.success(`Assigned ${newSubject} for ${newClass}`);
  }

  function assignAllSubjects(teacherId: string) {
    setTeachers((list) =>
      list.map((t) =>
        t.id === teacherId
          ? {
              ...t,
              assignments: [
                ...t.assignments,
                ...DEFAULT_SUBJECTS.filter(
                  (s) => !t.assignments.some((a) => a.className === newClass && a.subject === s),
                ).map((s) => ({ className: newClass, subject: s, classTeacher: false })),
              ],
            }
          : t,
      ),
    );
    toast.success(`Assigned all subjects for ${newClass}`);
  }

  function removeAssignment(teacherId: string, idx: number) {
    setTeachers((list) =>
      list.map((t) =>
        t.id === teacherId ? { ...t, assignments: t.assignments.filter((_, i) => i !== idx) } : t,
      ),
    );
  }

  function toggleClassTeacher(teacherId: string, idx: number) {
    setTeachers((list) =>
      list.map((t) =>
        t.id === teacherId
          ? {
              ...t,
              assignments: t.assignments.map((a, i) =>
                i === idx ? { ...a, classTeacher: !a.classTeacher } : a,
              ),
            }
          : t,
      ),
    );
  }

  return (
    <div>
      <PageHeader title="Teachers" description="Invite new teachers, approve requests and manage class assignments." />

      <div className="mb-6">
        <Button variant="outline" size="sm" onClick={() => setHasData((v) => !v)}>
          {hasData ? "Clear data (preview empty state)" : "Restore data"}
        </Button>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
        <SectionCard title="Teacher invite code" description="Share this code so teachers can create an account under your school.">
          <div className="flex items-center gap-2">
            <div className="numeric flex-1 rounded-lg border border-hairline bg-secondary/40 px-3 py-2.5 text-base font-medium tracking-wider">
              {inviteCode}
            </div>
            <Button variant="outline" size="icon" onClick={copyCode} aria-label="Copy code">
              <Copy className="size-4" />
            </Button>
            <Button variant="outline" size="icon" onClick={regenerate} aria-label="Regenerate code">
              <RefreshCw className="size-4" />
            </Button>
          </div>
          <DataToggleNote>Anyone with this code can request to join as a teacher. You must still approve them below.</DataToggleNote>
        </SectionCard>

        <SectionCard title="Pending approvals" description="Teachers who signed up with your invite code.">
          {!hasData || pending.length === 0 ? (
            <EmptyState
              icon={Check}
              title="No pending requests"
              description="New teacher sign-ups using your invite code will appear here for approval."
            />
          ) : (
            <div className="space-y-2.5">
              {pending.map((t) => (
                <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-hairline px-3.5 py-3">
                  <div>
                    <div className="text-sm font-medium">{t.name}</div>
                    <div className="text-xs text-muted-foreground">{t.email} · requested {t.requestedAt}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="sm" onClick={() => approve(t)}>
                      <Check className="mr-1 size-3.5" /> Approve
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => decline(t)}>
                      <X className="mr-1 size-3.5" /> Decline
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      <div className="mt-6">
        <SectionCard
          title="Assign classes & subjects"
          description="Choose a class and subject, then apply it to a teacher below."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Select value={newClass} onValueChange={setNewClass}>
                <SelectTrigger className="w-[140px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CLASSES.map((c) => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={newSubject} onValueChange={setNewSubject}>
                <SelectTrigger className="w-[190px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {DEFAULT_SUBJECTS.map((s) => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          }
        >
          {!hasData || teachers.length === 0 ? (
            <EmptyState icon={Plus} title="No teachers yet" description="Approve a pending teacher to start assigning classes." />
          ) : (
            <div className="space-y-4">
              {teachers.map((t) => (
                <div key={t.id} className="rounded-xl border border-hairline p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-medium">{t.name}</div>
                      <div className="text-xs text-muted-foreground">{t.email}</div>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" onClick={() => addAssignment(t.id)}>
                        <Plus className="mr-1 size-3.5" /> Assign {newSubject} ({newClass})
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => assignAllSubjects(t.id)}>
                        Assign all subjects — {newClass}
                      </Button>
                    </div>
                  </div>
                  {t.assignments.length > 0 ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {t.assignments.map((a, idx) => (
                        <span
                          key={`${a.className}-${a.subject}-${idx}`}
                          className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-secondary/40 px-2.5 py-1 text-xs"
                        >
                          {a.className} · {a.subject}
                          <button
                            onClick={() => toggleClassTeacher(t.id, idx)}
                            title="Toggle class teacher"
                            className={a.classTeacher ? "text-gold" : "text-muted-foreground"}
                          >
                            <Star className="size-3.5" fill={a.classTeacher ? "currentColor" : "none"} />
                          </button>
                          <button onClick={() => removeAssignment(t.id, idx)} className="text-muted-foreground hover:text-destructive">
                            <Trash2 className="size-3.5" />
                          </button>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-muted-foreground">No assignments yet.</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      <div className="mt-6">
        <SectionCard title="Active teachers" description="All approved teachers at your school.">
          {!hasData || teachers.length === 0 ? (
            <EmptyState icon={Check} title="No active teachers" description="Approved teachers will be listed here." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Assignments</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {teachers.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="font-medium">{t.name}</TableCell>
                    <TableCell className="text-muted-foreground">{t.email}</TableCell>
                    <TableCell>
                      {t.assignments.length === 0 ? (
                        <span className="text-muted-foreground">None</span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {t.assignments.map((a, i) => (
                            <Pill key={i} tone={a.classTeacher ? "gold" : "slate"}>
                              {a.className} · {a.subject}
                              {a.classTeacher ? " · CT" : ""}
                            </Pill>
                          ))}
                        </div>
                      )}
                    </TableCell>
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
