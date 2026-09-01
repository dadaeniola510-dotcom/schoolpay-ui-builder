import { useState, useEffect, useRef, useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { Plus, Trash2, Save, Check } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, Money, Pill } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/lib/auth-context";
import { useClasses, useFeeStructures, useTerms, type FeeStructureRow } from "@/lib/supabase-data";
import { seedDefaultClassesServer } from "@/lib/classes.server";
import { saveFeeStructureServer } from "@/lib/fee-structures.server";
import { koboToNaira } from "@/lib/dashboard-utils";

export const Route = createFileRoute("/principal/fee-structures")({
  head: () => ({
    meta: [
      { title: "Fee Structures — SchoolPay Lite" },
      { name: "description", content: "Build per-class, per-term fee structures with line items and partial payment rules." },
      { property: "og:title", content: "Fee Structures — SchoolPay Lite" },
      { property: "og:description", content: "Build per-class, per-term fee structures with line items and partial payment rules." },
    ],
  }),
  component: FeeStructuresPage,
});

type LineItem = { id: string; label: string; amount: number };

function FeeStructuresPage() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: classes, reload: reloadClasses } = useClasses(schoolId);
  const { data: feeStructures, loading, reload: reloadStructures } = useFeeStructures(schoolId);
  const { data: terms } = useTerms(schoolId);

  const classList = classes ?? [];
  const structures = feeStructures ?? [];

  // Determine the current term
  const currentTerm = useMemo(
    () => (terms ?? []).find((t) => t.is_current) ?? null,
    [terms],
  );

  // Auto-seed default Nigerian classes if the school has none yet
  const seedingRef = useRef(false);
  useEffect(() => {
    if (!schoolId || classes === null || seedingRef.current) return;
    if (classes.length > 0) return;
    seedingRef.current = true;
    seedDefaultClassesServer({ data: { schoolId } }).then((res) => {
      if (res.ok) {
        reloadClasses();
      } else {
        toast.error("Could not initialise classes: " + res.error);
        seedingRef.current = false;
      }
    });
  }, [schoolId, classes, reloadClasses]);

  // --- Form state ---
  const [selectedClassId, setSelectedClassId] = useState("");
  const [items, setItems] = useState<LineItem[]>([{ id: "n1", label: "Tuition", amount: 0 }]);
  const [partialAllowed, setPartialAllowed] = useState(false);
  const [minPercent, setMinPercent] = useState(50);
  const [saving, setSaving] = useState(false);

  const selectedClassName = classList.find((c) => c.id === selectedClassId)?.name ?? "";

  const total = items.reduce((s, i) => s + (Number.isFinite(i.amount) ? i.amount : 0), 0);

  function addItem() {
    setItems((prev) => [...prev, { id: `n${Date.now()}`, label: "", amount: 0 }]);
  }
  function updateItem(id: string, patch: Partial<LineItem>) {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  }
  function removeItem(id: string) {
    setItems((prev) => prev.filter((i) => i.id !== id));
  }

  function resetForm() {
    setSelectedClassId("");
    setItems([{ id: "n1", label: "Tuition", amount: 0 }]);
    setPartialAllowed(false);
    setMinPercent(50);
  }

  async function saveStructure() {
    if (!selectedClassId) {
      toast.error("Select a class");
      return;
    }
    if (items.length === 0 || items.some((i) => !i.label.trim())) {
      toast.error("Every line item needs a label");
      return;
    }
    if (!schoolId) return;

    setSaving(true);
    const result = await saveFeeStructureServer({
      data: {
        schoolId,
        classId: selectedClassId,
        termId: currentTerm?.id ?? null,
        items: items.map((i) => ({
          name: i.label.trim(),
          amount_kobo: Math.round(i.amount * 100),
        })),
        compulsory: !partialAllowed,
      },
    });
    setSaving(false);

    if (!result.ok) {
      toast.error("Failed to save: " + result.error);
      return;
    }

    toast.success(`Fee structure saved for ${selectedClassName}`);
    resetForm();
    reloadStructures();
  }

  // --- Group saved structures by class ---
  const structuresByClass = useMemo(() => {
    const map = new Map<string, { classId: string; totalKobo: number; items: FeeStructureRow[] }>();
    for (const s of structures) {
      if (!s.class_id) continue;
      const existing = map.get(s.class_id);
      if (existing) {
        existing.totalKobo += s.amount_kobo;
        existing.items.push(s);
      } else {
        map.set(s.class_id, { classId: s.class_id, totalKobo: s.amount_kobo, items: [s] });
      }
    }
    return map;
  }, [structures]);

  const classNameById = useMemo(() => {
    const map = new Map<string, string>();
    classList.forEach((c) => map.set(c.id, c.name));
    return map;
  }, [classList]);

  // Classes that have a fee structure, in the canonical class order
  const classesWithFees = classList.filter((c) => structuresByClass.has(c.id));
  const classesWithoutFees = classList.filter((c) => !structuresByClass.has(c.id));
  const progress = classList.length > 0 ? Math.round((classesWithFees.length / classList.length) * 100) : 0;

  return (
    <div>
      <PageHeader title="Fee Structures" description="Set line-item fees per class for this term." />

      <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <SectionCard
          title="Build a fee structure"
          description="Add line items such as Tuition, Development levy, Books and Exam fee."
          actions={
            <Select value={selectedClassId} onValueChange={setSelectedClassId}>
              <SelectTrigger className="w-[200px]"><SelectValue placeholder="Select class…" /></SelectTrigger>
              <SelectContent>
                {classList.map((c) => {
                  const hasFee = structuresByClass.has(c.id);
                  return (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name} {hasFee && "✓"}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          }
        >
          <div className="space-y-3">
            {items.map((item) => (
              <div key={item.id} className="flex items-center gap-2">
                <Input
                  value={item.label}
                  onChange={(e) => updateItem(item.id, { label: e.target.value })}
                  placeholder="e.g. Tuition"
                  className="flex-1"
                />
                <Input
                  type="number"
                  value={item.amount || ""}
                  onChange={(e) => updateItem(item.id, { amount: Number(e.target.value) })}
                  placeholder="Amount"
                  className="numeric w-36"
                />
                <Button variant="ghost" size="icon" onClick={() => removeItem(item.id)} aria-label="Remove item">
                  <Trash2 className="size-4 text-muted-foreground" />
                </Button>
              </div>
            ))}
            <Button variant="outline" size="sm" onClick={addItem}>
              <Plus className="mr-1 size-3.5" /> Add line item
            </Button>
          </div>

          <div className="mt-5 flex items-center justify-between rounded-lg border border-hairline bg-secondary/40 px-4 py-3">
            <span className="text-sm font-medium">Total for {selectedClassName || "—"}</span>
            <Money value={total} className="text-lg font-semibold text-navy" />
          </div>

          <div className="mt-5 space-y-3 rounded-lg border border-hairline p-4">
            <div className="flex items-center justify-between">
              <div>
                <Label htmlFor="partial">Allow partial payments</Label>
                <p className="text-xs text-muted-foreground">Parents can pay in instalments for this class.</p>
              </div>
              <Switch id="partial" checked={partialAllowed} onCheckedChange={setPartialAllowed} />
            </div>
            <div className="flex items-center gap-3">
              <Label htmlFor="minPercent" className="w-48 shrink-0 text-sm text-muted-foreground">
                Minimum percentage upfront
              </Label>
              <Input
                id="minPercent"
                type="number"
                disabled={!partialAllowed}
                value={minPercent}
                onChange={(e) => setMinPercent(Number(e.target.value))}
                className="numeric w-24"
              />
              <span className="text-sm text-muted-foreground">%</span>
            </div>
          </div>

          <Button className="mt-5" onClick={saveStructure} disabled={saving}>
            <Save className="mr-1.5 size-4" /> {saving ? "Saving…" : `Save structure for ${selectedClassName || "—"}`}
          </Button>
        </SectionCard>

        <SectionCard
          title="Saved structures"
          description={`${classesWithFees.length} of ${classList.length} classes have fees set`}
        >
          {loading ? (
            <p className="py-6 text-sm text-muted-foreground">Loading…</p>
          ) : structures.length === 0 ? (
            <EmptyState icon={Plus} title="No fee structures yet" description="Build one to see it listed here." />
          ) : (
            <div className="space-y-3">
              {/* Progress bar */}
              <div className="rounded-lg border border-hairline p-3">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-medium text-muted-foreground">Progress</span>
                  <span className="font-semibold">{progress}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full rounded-full bg-emerald transition-all"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>

              {/* Classes with fees */}
              {classesWithFees.map((c) => {
                const entry = structuresByClass.get(c.id)!;
                const firstItem = entry.items[0];
                return (
                  <div key={c.id} className="rounded-lg border border-hairline p-3.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-sm font-medium">
                        <Check className="size-3.5 text-emerald" />
                        {c.name}
                      </div>
                      <Pill tone={firstItem?.compulsory ? "slate" : "emerald"}>
                        {firstItem?.compulsory ? "Full payment only" : "Instalments allowed"}
                      </Pill>
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {entry.items.map((i) => i.name).join(" · ")}
                    </div>
                    <div className="mt-2 flex justify-between text-sm font-semibold">
                      <span>Total</span>
                      <Money value={koboToNaira(entry.totalKobo)} />
                    </div>
                  </div>
                );
              })}

              {/* Classes still needing a fee */}
              {classesWithoutFees.length > 0 && (
                <div className="rounded-lg border border-dashed border-hairline p-3">
                  <div className="mb-2 text-xs font-medium text-muted-foreground">
                    Still needs a fee structure ({classesWithoutFees.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {classesWithoutFees.map((c) => (
                      <span
                        key={c.id}
                        className="rounded-md bg-secondary px-2 py-1 text-xs text-muted-foreground"
                      >
                        {c.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
