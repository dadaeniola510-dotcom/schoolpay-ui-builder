import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { BookOpen, Plus, Trash2 } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth-context";
import { useSubjects } from "@/lib/supabase-data";
import { createSubjectServer, deleteSubjectServer } from "@/lib/teacher-assignments.server";

export const Route = createFileRoute("/principal/subjects")({
  head: () => ({
    meta: [
      { title: "Subjects — SchoolPay Lite" },
      { name: "description", content: "Create and manage subjects for your school." },
      { property: "og:title", content: "Subjects — SchoolPay Lite" },
      { property: "og:description", content: "Create and manage subjects for your school." },
    ],
  }),
  component: SubjectsPage,
});

function SubjectsPage() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: subjects, loading, reload } = useSubjects(schoolId);

  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [saving, setSaving] = useState(false);

  async function addSubject() {
    if (!name.trim()) {
      toast.error("Enter a subject name.");
      return;
    }
    if (!schoolId) return;
    setSaving(true);
    const result = await createSubjectServer({
      data: { schoolId, name: name.trim(), code: code.trim() },
    });
    setSaving(false);
    if (!result.ok) {
      toast.error("Could not create subject", { description: result.error });
      return;
    }
    toast.success("Subject added", { description: result.subject.name });
    setName("");
    setCode("");
    reload();
  }

  async function removeSubject(id: string, subjectName: string) {
    const result = await deleteSubjectServer({ data: { subjectId: id, schoolId: schoolId ?? "" } });
    if (!result.ok) {
      toast.error("Could not delete subject", { description: result.error });
      return;
    }
    toast.success("Subject deleted", { description: subjectName });
    reload();
  }

  return (
    <div>
      <PageHeader
        title="Subjects"
        description="Create subjects for your school. These are assigned to teachers to unlock their Scores and Homework pages."
      />

      <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
        <SectionCard
          title="Add a subject"
          description="Name and optional short code (e.g. MTH for Mathematics)."
        >
          <div className="grid gap-4">
            <div>
              <Label htmlFor="subj-name" className="text-xs text-muted-foreground">
                Subject name
              </Label>
              <Input
                id="subj-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Mathematics"
                className="mt-2"
              />
            </div>
            <div>
              <Label htmlFor="subj-code" className="text-xs text-muted-foreground">
                Short code (optional)
              </Label>
              <Input
                id="subj-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="e.g. MTH"
                className="mt-2"
                maxLength={6}
              />
            </div>
            <Button onClick={addSubject} disabled={saving} className="w-full">
              <Plus className="size-4" /> {saving ? "Adding…" : "Add subject"}
            </Button>
          </div>
        </SectionCard>

        <SectionCard title="Your subjects" description="All subjects at your school.">
          {loading ? (
            <div className="py-6 text-sm text-muted-foreground">Loading…</div>
          ) : !subjects || subjects.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No subjects yet"
              description="Add your first subject on the left. Teachers need subjects assigned to access Scores and Homework."
            />
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {subjects.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-hairline bg-secondary/30 px-4 py-3"
                >
                  <div>
                    <p className="text-sm font-medium text-foreground">{s.name}</p>
                    {s.code ? (
                      <p className="font-mono text-xs text-muted-foreground">{s.code}</p>
                    ) : null}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8 text-muted-foreground hover:text-destructive"
                    onClick={() => removeSubject(s.id, s.name)}
                    aria-label={`Delete ${s.name}`}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
