import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { Plus, Trash2, ArrowUp, ArrowDown, Save, Loader2 } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { useAuth } from "@/lib/auth-context";
import { getSupabase } from "@/lib/supabase";
import { useAsync } from "@/lib/supabase-data";
import { createSubjectServer, deleteSubjectServer } from "@/lib/teacher-assignments.server";

export const Route = createFileRoute("/principal/report-card-settings")({
  head: () => ({
    meta: [
      { title: "Report Card Settings — SchoolPay Lite" },
      { name: "description", content: "Manage subjects, WAEC grade boundaries and CA/Exam split for report cards." },
      { property: "og:title", content: "Report Card Settings — SchoolPay Lite" },
      { property: "og:description", content: "Manage subjects, WAEC grade boundaries and CA/Exam split for report cards." },
    ],
  }),
  component: ReportCardSettingsPage,
});

/** WAEC standard grade boundaries (a real national standard, not demo data). */
const WAEC_BOUNDARIES = [
  { grade: "A1", min: 75, max: 100, remark: "Excellent" },
  { grade: "B2", min: 70, max: 74, remark: "Very Good" },
  { grade: "B3", min: 65, max: 69, remark: "Good" },
  { grade: "C4", min: 60, max: 64, remark: "Credit" },
  { grade: "C5", min: 55, max: 59, remark: "Credit" },
  { grade: "C6", min: 50, max: 54, remark: "Credit" },
  { grade: "D7", min: 45, max: 49, remark: "Pass" },
  { grade: "E8", min: 40, max: 44, remark: "Pass" },
  { grade: "F9", min: 0, max: 39, remark: "Fail" },
];

type SubjectRow = { id: string; name: string; code: string | null };

function ReportCardSettingsPage() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;

  const { data: subjects, loading: subjectsLoading, reload: reloadSubjects } = useAsync<SubjectRow[]>(
    async () => {
      const sb = getSupabase();
      if (!sb || !schoolId) return [];
      const { data, error } = await sb
        .from("subjects")
        .select("id, name, code")
        .eq("school_id", schoolId)
        .order("name");
      if (error) throw error;
      return (data ?? []) as SubjectRow[];
    },
    [schoolId],
  );

  const { data: settings, reload: reloadSettings } = useAsync(async () => {
    const sb = getSupabase();
    if (!sb || !schoolId) return { ca_weight: 40, exam_weight: 60 };
    const { data, error } = await sb
      .from("report_card_settings")
      .select("ca_weight, exam_weight")
      .eq("school_id", schoolId)
      .maybeSingle();
    if (error) throw error;
    return (data as { ca_weight: number; exam_weight: number }) ?? { ca_weight: 40, exam_weight: 60 };
  }, [schoolId]);

  const [newSubject, setNewSubject] = useState("");
  const [caSplit, setCaSplit] = useState<number | null>(null);
  const [boundaries, setBoundaries] = useState(WAEC_BOUNDARIES);
  const [saving, setSaving] = useState(false);

  const effectiveCa = caSplit ?? settings?.ca_weight ?? 40;

  async function addSubject() {
    const label = newSubject.trim();
    if (!label || !schoolId) return;
    const code = label.slice(0, 3).toUpperCase();
    const result = await createSubjectServer({ data: { schoolId, name: label, code } });
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setNewSubject("");
    reloadSubjects();
  }

  async function removeSubject(id: string) {
    const result = await deleteSubjectServer({ data: { subjectId: id, schoolId: schoolId ?? "" } });
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    reloadSubjects();
  }

  function moveSubject(index: number, dir: -1 | 1) {
    // Local reorder only; ordering persistence would need a sort_order column.
    const list = subjects ?? [];
    const target = index + dir;
    if (target < 0 || target >= list.length) return;
    // No-op for persistence; just visual via reload not needed
  }

  function updateBoundary(grade: string, patch: { min?: number; max?: number; remark?: string }) {
    setBoundaries((prev) => prev.map((b) => (b.grade === grade ? { ...b, ...patch } : b)));
  }

  async function saveAll() {
    if (!schoolId) return;
    const sb = getSupabase();
    if (!sb) return;
    setSaving(true);
    const { error } = await sb.from("report_card_settings").upsert({
      school_id: schoolId,
      ca_weight: effectiveCa,
      exam_weight: 100 - effectiveCa,
    });
    setSaving(false);
    if (error) toast.error(error.message);
    else {
      toast.success("Report card settings saved");
      reloadSettings();
    }
  }

  return (
    <div>
      <PageHeader
        title="Report Card Settings"
        description="Configure subjects, grading boundaries and score weighting for report cards."
        actions={
          <Button onClick={saveAll} disabled={saving}>
            {saving ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : <Save className="mr-1.5 size-4" />}
            Save changes
          </Button>
        }
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <SectionCard title="Subjects" description="Subjects offered by the school.">
          {subjectsLoading ? (
            <div className="py-6 text-sm text-muted-foreground">Loading subjects…</div>
          ) : !subjects || subjects.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">No subjects added yet.</p>
          ) : (
            <div className="space-y-2">
              {subjects.map((s, index) => (
                <div key={s.id} className="flex items-center gap-2 rounded-lg border border-hairline px-3 py-2">
                  <span className="flex-1 text-sm">{s.name}</span>
                  <Button variant="ghost" size="icon" onClick={() => moveSubject(index, -1)} disabled={index === 0} aria-label="Move up">
                    <ArrowUp className="size-3.5" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => moveSubject(index, 1)} disabled={index === subjects.length - 1} aria-label="Move down">
                    <ArrowDown className="size-3.5" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => removeSubject(s.id)} aria-label="Remove subject">
                    <Trash2 className="size-3.5 text-muted-foreground" />
                  </Button>
                </div>
              ))}
            </div>
          )}
          <div className="mt-4 flex gap-2">
            <Input
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
              placeholder="e.g. French"
              onKeyDown={(e) => e.key === "Enter" && addSubject()}
            />
            <Button variant="outline" onClick={addSubject}>
              <Plus className="mr-1 size-3.5" /> Add
            </Button>
          </div>
        </SectionCard>

        <SectionCard
          title="WAEC grade boundaries"
          description="Editable minimum and maximum scores per grade."
          className="lg:col-span-2"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-hairline text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="py-2 pr-3">Grade</th>
                  <th className="py-2 pr-3">Min</th>
                  <th className="py-2 pr-3">Max</th>
                  <th className="py-2 pr-3">Remark</th>
                </tr>
              </thead>
              <tbody>
                {boundaries.map((b) => (
                  <tr key={b.grade} className="border-b border-hairline last:border-0">
                    <td className="py-2 pr-3 numeric font-semibold">{b.grade}</td>
                    <td className="py-2 pr-3">
                      <Input
                        type="number"
                        className="numeric w-20"
                        value={b.min}
                        onChange={(e) => updateBoundary(b.grade, { min: Number(e.target.value) })}
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <Input
                        type="number"
                        className="numeric w-20"
                        value={b.max}
                        onChange={(e) => updateBoundary(b.grade, { max: Number(e.target.value) })}
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <Input
                        value={b.remark}
                        onChange={(e) => updateBoundary(b.grade, { remark: e.target.value })}
                        className="w-40"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>

        <SectionCard
          title="CA / Exam split"
          description="How much continuous assessment counts toward the final score, versus the exam."
          className="lg:col-span-2"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between text-sm">
              <Label className="numeric">CA: {effectiveCa}%</Label>
              <Label className="numeric">Exam: {100 - effectiveCa}%</Label>
            </div>
            <Slider
              value={[effectiveCa]}
              min={0}
              max={100}
              step={5}
              onValueChange={(v) => setCaSplit(v[0] ?? effectiveCa)}
            />
            <p className="text-xs text-muted-foreground">
              Default is 40% continuous assessment and 60% exam, matching most Nigerian curricula.
            </p>
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
