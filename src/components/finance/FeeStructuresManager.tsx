/**
 * Shared fee-structure manager — used by BOTH the Financial Staff dashboard
 * and (when the owner enables it) the Principal dashboard. The backend
 * `saveFeeStructureServer` enforces authorization, so this component does
 * not need to know which role is using it.
 */
import { useState, useEffect, useRef, useMemo } from "react";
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

type LineItem = { id: string; label: string; amount: number; optional?: boolean };

export function FeeStructuresManager() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: classes, reload: reloadClasses } = useClasses(schoolId);
  const { data: feeStructures, loading, reload: reloadStructures } = useFeeStructures(schoolId);
  const { data: terms } = useTerms(schoolId);

  const classList = classes ?? [];
  const structures = feeStructures ?? [];

  const currentTerm = useMemo(() => (terms ?? []).find((t) => t.is_current) ?? null, [terms]);

  const seedingRef = useRef(false);
  useEffect(() => {
    if (!schoolId || classes === null || seedingRef.current) return;
    if (classes.length > 0) return;
    seedingRef.current = true;
    seedDefaultClassesServer({ data: { schoolId } }).then((res) => {
      if (res.ok) reloadClasses();
      else { toast.error("Could not initialise classes: " + res.error); seedingRef.current = false; }
    });
  }, [schoolId, classes, reloadClasses]);

  const [selectedClassId, setSelectedClassId] = useState("");
  const [items, setItems] = useState<LineItem[]>([{ id: "n1", label: "Tuition", amount: 0 }]);
  const [partialAllowed, setPartialAllowed] = useState(false);
  const [saving, setSaving] = useState(false);

  const selectedClassName = classList.find((c) => c.id === selectedClassId)?.name ?? "";
  const amountOf = (i: LineItem) => (Number.isFinite(i.amount) ? i.amount : 0);
  const total = items.filter((i) => !i.optional).reduce((s, i) => s + amountOf(i), 0);
  const optionalTotal = items.filter((i) => i.optional).reduce((s, i) => s + amountOf(i), 0);

  function chooseClass(classId: string) {
    setSelectedClassId(classId);
    const existing = structures.filter((f) => f.class_id === classId);
    if (existing.length > 0) {
      setItems(existing.map((f) => ({ id: f.id, label: f.name, amount: koboToNaira(f.amount_kobo), optional: !!f.optional })));
      setPartialAllowed(existing[0]?.compulsory === false);
    } else {
      setItems([{ id: "n1", label: "Tuition", amount: 0 }]);
      setPartialAllowed(false);
    }
  }
  function addItem() { setItems((prev) => [...prev, { id: `n${Date.now()}`, label: "", amount: 0 }]); }
  function updateItem(id: string, patch: Partial<LineItem>) { setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i))); }
  function removeItem(id: string) { setItems((prev) => prev.filter((i) => i.id !== id)); }
  function resetForm() { setSelectedClassId(""); setItems([{ id: "n1", label: "Tuition", amount: 0 }]); setPartialAllowed(false); }

  async function saveStructure() {
    if (!selectedClassId) { toast.error("Select a class"); return; }
    if (items.length === 0 || items.some((i) => !i.label.trim())) { toast.error("Every line item needs a label"); return; }
    if (!schoolId) return;
    setSaving(true);
    const result = await saveFeeStructureServer({
      data: {
        schoolId, classId: selectedClassId, termId: currentTerm?.id ?? null,
        items: items.map((i) => ({ name: i.label.trim(), amount_kobo: Math.round(i.amount * 100), optional: !!i.optional })),
        compulsory: !partialAllowed,
      },
    });
    setSaving(false);
    if (!result.ok) { toast.error("Failed to save: " + result.error); return; }
    toast.success(`Fee structure saved for ${selectedClassName}`);
    resetForm();
    reloadStructures();
  }

  const structuresByClass = useMemo(() => {
    const map = new Map<string, { classId: string; totalKobo: number; items: FeeStructureRow[] }>();
    for (const s of structures) {
      if (!s.class_id) continue;
      const existing = map.get(s.class_id);
      if (existing) { if (!s.optional) existing.totalKobo += s.amount_kobo; existing.items.push(s); }
      else map.set(s.class_id, { classId: s.class_id, totalKobo: s.optional ? 0 : s.amount_kobo, items: [s] });
    }
    return map;
  }, [structures]);

  const classNameById = useMemo(() => {
    const map = new Map<string, string>();
    classList.forEach((c) => map.set(c.id, c.name));
    return map;
  }, [classList]);

  const classesWithFees = classList.filter((c) => structuresByClass.has(c.id));
  const classesWithoutFees = classList.filter((c) => !structuresByClass.has(c.id));
  const progress = classList.length > 0 ? Math.round((classesWithFees.length / classList.length) * 100) : 0;

  return (
    <div>
      <PageHeader title="Fee Structures" description="Set line-item fees per class for this term." />
      <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <SectionCard
          title="Build a fee structure"
          description="Pick a class, then add its fees. Choosing a class that already has fees lets you edit them."
        >
          <div className="space-y-5">
            <div className="space-y-1.5">
              <Label>Class</Label>
              <Select value={selectedClassId} onValueChange={chooseClass}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Select a class…" /></SelectTrigger>
                <SelectContent>
                  {classList.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.name}{structuresByClass.has(c.id) ? "  ✓ has fees" : ""}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-3">
              <div className="flex items-end justify-between">
                <Label>Fee items</Label>
                <span className="text-xs text-muted-foreground">{currentTerm ? `${currentTerm.name} ${currentTerm.session ?? ""}` : "Set the current term first"}</span>
              </div>
              {items.map((item, idx) => (
                <div key={item.id} className="space-y-3 rounded-xl border border-hairline bg-card p-3.5">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-medium text-muted-foreground">{idx + 1}</span>
                    <Input value={item.label} onChange={(e) => updateItem(item.id, { label: e.target.value })} placeholder="Item name, e.g. Tuition" className="min-w-0 flex-1" />
                    <Button variant="ghost" size="icon" className="shrink-0" onClick={() => removeItem(item.id)} aria-label="Remove item">
                      <Trash2 className="size-4 text-muted-foreground" />
                    </Button>
                  </div>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">₦</span>
                    <Input type="number" inputMode="decimal" value={item.amount || ""} onChange={(e) => updateItem(item.id, { amount: Number(e.target.value) })} placeholder="Amount" className="numeric pl-7" />
                  </div>
                  <div className="grid grid-cols-2 gap-1 rounded-lg bg-secondary p-1 text-sm">
                    {([false, true] as const).map((opt) => {
                      const on = !!item.optional === opt;
                      return (
                        <button
                          key={String(opt)}
                          type="button"
                          onClick={() => updateItem(item.id, { optional: opt })}
                          className={`rounded-md px-3 py-1.5 font-medium transition-colors ${on ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}
                        >
                          {opt ? "Optional" : "Compulsory"}
                        </button>
                      );
                    })}
                  </div>
                  {item.optional ? <p className="text-xs text-muted-foreground">Billed only if the parent chooses it, for example uniform for new pupils.</p> : null}
                </div>
              ))}
              <Button variant="outline" size="sm" onClick={addItem}><Plus className="mr-1 size-3.5" /> Add fee item</Button>
            </div>

            <div className="space-y-1.5 rounded-xl border border-hairline bg-secondary/40 p-4">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="font-medium">Compulsory total{selectedClassName ? ` · ${selectedClassName}` : ""}</span>
                <Money value={total} className="text-lg font-semibold text-navy" />
              </div>
              {optionalTotal > 0 ? (
                <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                  <span>Optional extras (parent chooses)</span>
                  <Money value={optionalTotal} />
                </div>
              ) : null}
            </div>

            <div className="flex items-start justify-between gap-4 rounded-xl border border-hairline p-4">
              <div className="min-w-0">
                <Label htmlFor="partial" className="text-sm font-medium">Allow part payments</Label>
                <p className="mt-0.5 text-xs text-muted-foreground">Parents can pay this class's fees in instalments. When off, they must pay in full.</p>
              </div>
              <Switch id="partial" className="mt-0.5 shrink-0" checked={partialAllowed} onCheckedChange={setPartialAllowed} />
            </div>

            <Button className="w-full sm:w-auto" onClick={saveStructure} disabled={saving || !selectedClassId}>
              <Save className="mr-1.5 size-4" /> {saving ? "Saving…" : selectedClassName ? `Save fees for ${selectedClassName}` : "Select a class to save"}
            </Button>
          </div>
        </SectionCard>

        <SectionCard title="Saved structures" description={`${classesWithFees.length} of ${classList.length} classes have fees set`}>
          <div className="space-y-3">
            {loading ? (
              <p className="py-6 text-sm text-muted-foreground">Loading…</p>
            ) : structures.length === 0 ? (
              <EmptyState icon={Plus} title="No fee structures yet" description="Build one to see it listed here." />
            ) : (
              <>
                <div className="rounded-xl border border-hairline p-3">
                  <div className="mb-1.5 flex items-center justify-between text-xs"><span className="font-medium text-muted-foreground">Classes with fees</span><span className="font-semibold">{progress}%</span></div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-emerald transition-all" style={{ width: `${progress}%` }} /></div>
                </div>
                {classesWithFees.map((c) => {
                  const entry = structuresByClass.get(c.id)!;
                  const firstItem = entry.items[0];
                  return (
                    <div key={c.id} className="rounded-xl border border-hairline p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-sm font-semibold"><Check className="size-3.5 text-emerald" />{c.name}</div>
                        <Pill tone={firstItem?.compulsory ? "slate" : "emerald"}>{firstItem?.compulsory ? "Full payment" : "Part payments"}</Pill>
                      </div>
                      <ul className="mt-3 space-y-1.5 text-sm">
                        {entry.items.map((i) => (
                          <li key={i.id} className="flex items-center justify-between gap-3">
                            <span className="min-w-0 truncate text-muted-foreground">
                              {i.name}
                              {i.optional ? <span className="ml-2 rounded-full bg-gold-soft px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-gold">Optional</span> : null}
                            </span>
                            <Money value={koboToNaira(i.amount_kobo)} className="shrink-0" />
                          </li>
                        ))}
                      </ul>
                      <div className="mt-3 flex items-center justify-between border-t border-hairline pt-3 text-sm font-semibold">
                        <span>Compulsory total</span><Money value={koboToNaira(entry.totalKobo)} />
                      </div>
                      <Button variant="outline" size="sm" className="mt-3" onClick={() => chooseClass(c.id)}>Edit</Button>
                    </div>
                  );
                })}
                {classesWithoutFees.length > 0 && (
                  <div className="rounded-xl border border-dashed border-hairline p-3">
                    <div className="mb-2 text-xs font-medium text-muted-foreground">Still needs fees ({classesWithoutFees.length})</div>
                    <div className="flex flex-wrap gap-1.5">
                      {classesWithoutFees.map((c) => (
                        <button key={c.id} type="button" onClick={() => chooseClass(c.id)} className="rounded-md bg-secondary px-2 py-1 text-xs text-muted-foreground hover:bg-secondary/70">{c.name}</button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
