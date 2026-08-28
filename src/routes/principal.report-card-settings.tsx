import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { Plus, Trash2, ArrowUp, ArrowDown, RotateCcw, Save } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { DEFAULT_SUBJECTS, DEFAULT_TRAITS, GRADE_BOUNDARIES } from "@/lib/mock/principal";

export const Route = createFileRoute("/principal/report-card-settings")({
  head: () => ({
    meta: [
      { title: "Report Card Settings — SchoolPay Lite" },
      { name: "description", content: "Manage subjects, WAEC grade boundaries, trait categories and CA/Exam split for report cards." },
      { property: "og:title", content: "Report Card Settings — SchoolPay Lite" },
      { property: "og:description", content: "Manage subjects, WAEC grade boundaries, trait categories and CA/Exam split for report cards." },
    ],
  }),
  component: ReportCardSettingsPage,
});

type Boundary = { grade: string; min: number; max: number; remark: string };

function ReportCardSettingsPage() {
  const [subjects, setSubjects] = useState<string[]>(DEFAULT_SUBJECTS);
  const [newSubject, setNewSubject] = useState("");
  const [boundaries, setBoundaries] = useState<Boundary[]>(GRADE_BOUNDARIES);
  const [traits, setTraits] = useState<string[]>(DEFAULT_TRAITS);
  const [newTrait, setNewTrait] = useState("");
  const [caSplit, setCaSplit] = useState(40);

  function resetAll() {
    setSubjects(DEFAULT_SUBJECTS);
    setBoundaries(GRADE_BOUNDARIES);
    setTraits(DEFAULT_TRAITS);
    setCaSplit(40);
    toast.info("Reset to defaults");
  }

  function saveAll() {
    toast.success("Report card settings saved");
  }

  function addSubject() {
    const label = newSubject.trim();
    if (!label) return;
    setSubjects((prev) => [...prev, label]);
    setNewSubject("");
  }

  function removeSubject(index: number) {
    setSubjects((prev) => prev.filter((_, i) => i !== index));
  }

  function moveSubject(index: number, dir: -1 | 1) {
    setSubjects((prev) => {
      const next = [...prev];
      const target = index + dir;
      if (target < 0 || target >= next.length) return prev;
      const a = next[index];
      const b = next[target];
      if (a === undefined || b === undefined) return prev;
      next[index] = b;
      next[target] = a;
      return next;
    });
  }

  function updateBoundary(grade: string, patch: Partial<Boundary>) {
    setBoundaries((prev) => prev.map((b) => (b.grade === grade ? { ...b, ...patch } : b)));
  }

  function addTrait() {
    const label = newTrait.trim();
    if (!label) return;
    setTraits((prev) => [...prev, label]);
    setNewTrait("");
  }

  function removeTrait(index: number) {
    setTraits((prev) => prev.filter((_, i) => i !== index));
  }

  return (
    <div>
      <PageHeader
        title="Report Card Settings"
        description="Configure subjects, grading boundaries, behavioural traits and score weighting for report cards."
        actions={
          <div className="flex gap-2">
            <Button variant="outline" onClick={resetAll}>
              <RotateCcw className="mr-1.5 size-4" /> Reset
            </Button>
            <Button onClick={saveAll}>
              <Save className="mr-1.5 size-4" /> Save changes
            </Button>
          </div>
        }
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <SectionCard title="Subjects" description="Add, remove or reorder subjects offered by the school.">
          <div className="space-y-2">
            {subjects.map((subject, index) => (
              <div key={`${subject}-${index}`} className="flex items-center gap-2 rounded-lg border border-hairline px-3 py-2">
                <span className="flex-1 text-sm">{subject}</span>
                <Button variant="ghost" size="icon" onClick={() => moveSubject(index, -1)} disabled={index === 0} aria-label="Move up">
                  <ArrowUp className="size-3.5" />
                </Button>
                <Button variant="ghost" size="icon" onClick={() => moveSubject(index, 1)} disabled={index === subjects.length - 1} aria-label="Move down">
                  <ArrowDown className="size-3.5" />
                </Button>
                <Button variant="ghost" size="icon" onClick={() => removeSubject(index)} aria-label="Remove subject">
                  <Trash2 className="size-3.5 text-muted-foreground" />
                </Button>
              </div>
            ))}
          </div>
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

        <SectionCard title="Trait categories" description="Behavioural traits assessed on every report card.">
          <div className="flex flex-wrap gap-2">
            {traits.map((trait, index) => (
              <span
                key={`${trait}-${index}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-secondary/50 px-3 py-1 text-sm"
              >
                {trait}
                <button onClick={() => removeTrait(index)} aria-label={`Remove ${trait}`} className="text-muted-foreground hover:text-destructive">
                  <Trash2 className="size-3" />
                </button>
              </span>
            ))}
          </div>
          <div className="mt-4 flex gap-2">
            <Input
              value={newTrait}
              onChange={(e) => setNewTrait(e.target.value)}
              placeholder="e.g. Creativity"
              onKeyDown={(e) => e.key === "Enter" && addTrait()}
            />
            <Button variant="outline" onClick={addTrait}>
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
              <Label className="numeric">CA: {caSplit}%</Label>
              <Label className="numeric">Exam: {100 - caSplit}%</Label>
            </div>
            <Slider
              value={[caSplit]}
              min={0}
              max={100}
              step={5}
              onValueChange={(v) => setCaSplit(v[0] ?? caSplit)}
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
