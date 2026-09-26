import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { Copy, Check, Users, Mail, X, Trash2 } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, DataToggleNote } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/lib/auth-context";
import {
  inviteLinkFor,
  useSchoolStaff,
  useClasses,
  useSubjects,
} from "@/lib/supabase-data";
import { createStaffInvitationServer } from "@/lib/staff-invitation.server";
import {
  assignTeacherClassServer,
  assignTeacherSubjectsServer,
  unassignTeacherServer,
  deleteTeacherServer,
  getAllTeacherSubjectsServer,
  checkAllTeachersOrphanedServer,
  cleanupOrphanedTeacherServer,
} from "@/lib/teacher-assignments.server";
import { deleteSubjectServer } from "@/lib/teacher-assignments.server";

export const Route = createFileRoute("/principal/teachers")({
  head: () => ({
    meta: [
      { title: "Teachers — SchoolPay Lite" },
      { name: "description", content: "Invite teachers and manage their class and subject assignments." },
      { property: "og:title", content: "Teachers — SchoolPay Lite" },
      { property: "og:description", content: "Invite teachers and manage their class and subject assignments." },
    ],
  }),
  component: TeachersPage,
});

function TeachersPage() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: teachers, loading } = useSchoolStaff(schoolId, "teacher");
  const { data: classes, reload: reloadClasses } = useClasses(schoolId);
  const { data: subjects } = useSubjects(schoolId);

  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [teacherSubjects, setTeacherSubjects] = useState<Record<string, string[]>>({});
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [orphanedIds, setOrphanedIds] = useState<Set<string>>(new Set());

  const link = inviteCode && schoolId ? inviteLinkFor(inviteCode, schoolId) : "";

  // Fetch assigned subjects for all teachers + check for orphaned accounts
  useEffect(() => {
    if (!teachers || teachers.length === 0 || !schoolId) return;
    let cancelled = false;
    (async () => {
      const result = await getAllTeacherSubjectsServer({
        data: { userIds: teachers.map((t) => t.userId), schoolId },
      });
      if (!cancelled && result.ok) {
        setTeacherSubjects(result.data);
      }
      // Batch check all teachers for orphaned auth accounts in a single call
      const orphanResult = await checkAllTeachersOrphanedServer({
        data: { teacherUserIds: teachers.map((t) => t.userId), schoolId },
      });
      if (!cancelled && orphanResult.ok) {
        const orphaned = new Set<string>();
        for (const [userId, isOrphaned] of Object.entries(orphanResult.data)) {
          if (isOrphaned) orphaned.add(userId);
        }
        setOrphanedIds(orphaned);
      }
    })();
    return () => { cancelled = true; };
  }, [teachers, schoolId]);

  async function handleCreateInvite() {
    if (!schoolId) return;
    if (!inviteName.trim()) {
      toast.error("Enter the teacher's full name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inviteEmail.trim())) {
      toast.error("Enter a valid email address.");
      return;
    }
    setInviteBusy(true);
    const result = await createStaffInvitationServer({
      data: { email: inviteEmail.trim(), fullName: inviteName.trim(), role: "teacher" },
    });
    setInviteBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setInviteCode(result.inviteCode);
    toast.success("Invite link generated. Share it with the teacher.");
  }

  function copyCode() {
    if (!link) return;
    navigator.clipboard?.writeText(link).catch(() => {});
    toast.success("Invite link copied");
  }

  // Find the class a teacher is assigned to
  function teacherClassId(userId: string): string | null {
    return (classes ?? []).find((c) => c.teacher_id === userId)?.id ?? null;
  }

  async function handleClassChange(userId: string, classId: string | null) {
    if (!schoolId) return;
    setBusy(true);
    const result = await assignTeacherClassServer({
      data: { teacherUserId: userId, classId, schoolId },
    });
    setBusy(false);
    if (!result.ok) {
      toast.error("Could not assign class", { description: result.error });
      return;
    }
    reloadClasses();
    toast.success(classId ? "Class assigned" : "Class unassigned");
  }

  async function handleSubjectToggle(userId: string, subjectId: string, checked: boolean) {
    if (!schoolId) return;
    const current = teacherSubjects[userId] ?? [];
    const next = checked
      ? [...current, subjectId]
      : current.filter((id) => id !== subjectId);

    setTeacherSubjects((prev) => ({ ...prev, [userId]: next }));
    setBusy(true);
    const result = await assignTeacherSubjectsServer({
      data: { teacherUserId: userId, subjectIds: next, schoolId },
    });
    setBusy(false);
    if (!result.ok) {
      // Revert on failure
      setTeacherSubjects((prev) => ({ ...prev, [userId]: current }));
      toast.error("Could not update subjects", { description: result.error });
      return;
    }
    toast.success(checked ? "Subject assigned" : "Subject removed");
  }

  async function handleUnassign(userId: string) {
    if (!schoolId) return;
    setBusy(true);
    const result = await unassignTeacherServer({
      data: { teacherUserId: userId, schoolId },
    });
    setBusy(false);
    if (!result.ok) {
      toast.error("Could not unassign teacher", { description: result.error });
      return;
    }
    reloadClasses();
    setTeacherSubjects((prev) => ({ ...prev, [userId]: [] }));
    toast.success("Teacher unassigned", { description: "Class and subjects cleared." });
  }

  async function handleDelete(userId: string, name: string) {
    if (!schoolId) return;
    setBusy(true);
    const result = await deleteTeacherServer({
      data: { teacherUserId: userId, schoolId },
    });
    setBusy(false);
    if (!result.ok) {
      toast.error("Could not delete teacher", { description: result.error });
      return;
    }
    toast.success("Teacher deleted", { description: name });
  }

  async function handleCleanupOrphaned(userId: string, name: string) {
    if (!schoolId) return;
    setBusy(true);
    const result = await cleanupOrphanedTeacherServer({
      data: { teacherUserId: userId, schoolId },
    });
    setBusy(false);
    if (!result.ok) {
      toast.error("Cleanup failed", { description: result.error });
      return;
    }
    toast.success("Orphaned records cleaned up", { description: name });
  }

  return (
    <div>
      <PageHeader title="Teachers" description="Invite teachers, assign classes and subjects, and manage accounts." />

      <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
        <SectionCard
          title="Teacher invite"
          description="Create an invite link for a teacher. They'll verify their email before joining."
        >
          {inviteCode ? (
            <div className="space-y-3">
              <div className="rounded-lg border border-hairline bg-secondary/40 p-3">
                <p className="font-medium text-sm">Invite link generated:</p>
                <div className="mt-1 flex items-center gap-2">
                  <p className="flex-1 break-all text-xs text-muted-foreground">{link}</p>
                  <Button variant="outline" size="icon" className="shrink-0" onClick={copyCode} aria-label="Copy link">
                    <Copy className="size-3.5" />
                  </Button>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => { setInviteCode(null); setInviteName(""); setInviteEmail(""); }}
              >
                Create another invite
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5" htmlFor="ti-name">
                  Teacher's full name
                </label>
                <input
                  id="ti-name"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="e.g. Mr. John Adeyemi"
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5" htmlFor="ti-email">
                  Teacher's email
                </label>
                <input
                  id="ti-email"
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="teacher@school.edu.ng"
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              <Button className="w-full" onClick={handleCreateInvite} disabled={inviteBusy}>
                {inviteBusy ? "Creating invite…" : "Create invite link"}
              </Button>
            </div>
          )}
          <DataToggleNote>
            The teacher will verify their email with an 8-digit code before their account is activated.
            They get a basic dashboard with no class or subject access until you assign them below.
          </DataToggleNote>
        </SectionCard>

        <SectionCard title="How assignments work" description="The teacher permission model.">
          <ol className="space-y-3 text-sm text-muted-foreground">
            <li className="flex gap-2">
              <span className="rounded-full bg-gold-soft px-2 py-0.5 text-xs font-medium text-gold-foreground">1</span>
              A teacher signs up via the invite link and gets a basic dashboard — no Pupils, no Scores.
            </li>
            <li className="flex gap-2">
              <span className="rounded-full bg-gold-soft px-2 py-0.5 text-xs font-medium text-gold-foreground">2</span>
              Assign a <strong>class</strong> (one only) to unlock the Pupils section, scoped to that class.
            </li>
            <li className="flex gap-2">
              <span className="rounded-full bg-gold-soft px-2 py-0.5 text-xs font-medium text-gold-foreground">3</span>
              Assign <strong>subjects</strong> (one or more) to unlock Scores & Homework pages.
            </li>
            <li className="flex gap-2">
              <span className="rounded-full bg-gold-soft px-2 py-0.5 text-xs font-medium text-gold-foreground">4</span>
              Both are independent — a teacher can have neither, one, or both.
            </li>
          </ol>
        </SectionCard>
      </div>

      <div className="mt-6">
        <SectionCard title="Active teachers" description="Assign classes and subjects to each teacher.">
          {loading ? (
            <div className="py-6 text-sm text-muted-foreground">Loading…</div>
          ) : !teachers || teachers.length === 0 ? (
            <EmptyState
              icon={Check}
              title="No teachers yet"
              description="Teachers you invite will be listed here once they create their account."
            />
          ) : (
            <div className="space-y-3">
              {teachers.map((t) => {
                const currentClassId = teacherClassId(t.userId);
                const currentSubjects = teacherSubjects[t.userId] ?? [];
                const isExpanded = expandedId === t.userId;
                const assignedClass = (classes ?? []).find((c) => c.id === currentClassId);

                return (
                  <div
                    key={t.userId}
                    className="rounded-xl border border-hairline bg-secondary/20 overflow-hidden"
                  >
                    {/* Summary row */}
                    <div
                      className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 cursor-pointer hover:bg-secondary/40 transition-colors"
                      onClick={() => setExpandedId(isExpanded ? null : t.userId)}
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-foreground/10 text-sm font-medium">
                          {(t.fullName ?? "?").charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="text-sm font-medium text-foreground">{t.fullName ?? "—"}</p>
                          <p className="text-xs text-muted-foreground">
                            {t.email ? (
                              <span className="inline-flex items-center gap-1">
                                <Mail className="size-3" /> {t.email}
                              </span>
                            ) : "—"}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        {assignedClass ? (
                          <span className="rounded-full bg-emerald/15 px-2.5 py-1 font-medium text-emerald-foreground">
                            {assignedClass.name}
                          </span>
                        ) : (
                          <span className="rounded-full bg-muted px-2.5 py-1 text-muted-foreground">
                            No class
                          </span>
                        )}
                        {currentSubjects.length > 0 ? (
                          <span className="rounded-full bg-gold-soft px-2.5 py-1 font-medium text-gold-foreground">
                            {currentSubjects.length} subject{currentSubjects.length > 1 ? "s" : ""}
                          </span>
                        ) : (
                          <span className="rounded-full bg-muted px-2.5 py-1 text-muted-foreground">
                            No subjects
                          </span>
                        )}
                        {orphanedIds.has(t.userId) ? (
                          <span className="rounded-full bg-destructive/15 px-2.5 py-1 font-medium text-destructive">
                            Orphaned
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {/* Expanded assignment panel */}
                    {isExpanded && (
                      <div className="border-t border-hairline px-5 py-5 space-y-5">
                        {/* Class assignment */}
                        <div>
                          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-2">
                            Class assignment (one only — unlocks Pupils)
                          </p>
                          <Select
                            value={currentClassId ?? "none"}
                            onValueChange={(v) => handleClassChange(t.userId, v === "none" ? null : v)}
                          >
                            <SelectTrigger className="w-full sm:w-[280px]" disabled={busy}>
                              <SelectValue placeholder="Select a class…" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">No class assigned</SelectItem>
                              {(classes ?? []).map((c) => (
                                <SelectItem key={c.id} value={c.id}>
                                  {c.name}
                                  {c.teacher_id && c.teacher_id !== t.userId ? " (taken)" : ""}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        {/* Subject assignment */}
                        <div>
                          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-2">
                            Subject assignments (unlocks Scores & Homework)
                          </p>
                          {subjects && subjects.length > 0 ? (
                            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                              {subjects.map((s) => {
                                const checked = currentSubjects.includes(s.id);
                                return (
                                  <label
                                    key={s.id}
                                    className="flex items-center gap-2.5 rounded-lg border border-hairline bg-secondary/30 px-3 py-2.5 cursor-pointer hover:bg-secondary/50 transition-colors"
                                  >
                                    <Checkbox
                                      checked={checked}
                                      onCheckedChange={(v) =>
                                        handleSubjectToggle(t.userId, s.id, v === true)
                                      }
                                      disabled={busy}
                                    />
                                    <span className="text-sm text-foreground">{s.name}</span>
                                    {s.code ? (
                                      <span className="font-mono text-xs text-muted-foreground ml-auto">
                                        {s.code}
                                      </span>
                                    ) : null}
                                  </label>
                                );
                              })}
                            </div>
                          ) : (
                            <p className="text-sm text-muted-foreground">
                              No subjects yet.{" "}
                              <a href="/principal/subjects" className="font-medium text-foreground underline">
                                Create subjects first
                              </a>
                              .
                            </p>
                          )}
                        </div>

                        {/* Actions */}
                        <div className="flex flex-wrap gap-2 pt-2 border-t border-hairline">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleUnassign(t.userId)}
                            disabled={busy || (!currentClassId && currentSubjects.length === 0)}
                          >
                            <X className="size-3.5" /> Unassign all
                          </Button>
                          {orphanedIds.has(t.userId) ? (
                            <ConfirmButton
                              variant="outline"
                              size="sm"
                              className="text-destructive hover:text-destructive"
                              onConfirm={() => handleCleanupOrphaned(t.userId, t.fullName ?? "this teacher")}
                              confirmLabel="Click again to clean up"
                              disabled={busy}
                            >
                              <Trash2 className="size-3.5" /> Clean up orphaned records
                            </ConfirmButton>
                          ) : null}
                          <ConfirmButton
                            variant="ghost"
                            size="sm"
                            className="text-destructive hover:text-destructive"
                            onConfirm={() => handleDelete(t.userId, t.fullName ?? "this teacher")}
                            confirmLabel="Click again to permanently delete"
                            disabled={busy}
                          >
                            <Trash2 className="size-3.5" /> Delete teacher
                          </ConfirmButton>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
