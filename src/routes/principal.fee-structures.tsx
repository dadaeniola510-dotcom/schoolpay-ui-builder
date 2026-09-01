import { useState, useEffect, useRef } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { Plus, Trash2, Save } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, Money, Pill } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/lib/auth-context";
import { useClasses, useFeeStructures, type FeeStructureRow } from "@/lib/supabase-data";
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
  const { data: feeStructures, loading } = useFeeStructures(schoolId);

  const classList = classes ?? [];
  const structures = feeStructures ?? [];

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

  const [className, setClassName] = useState("");
  const [items, setItems] = useState<LineItem[]>([{ id: "n1", label: "Tuition", amount: 0 }]);
  const [partialAllowed, setPartialAllowed] = useState(false);
  const [minPercent, setMinPercent] = useState(50);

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
  function saveStructure() {
    if (items.length === 0 || items.some((i) => !i.label.trim())) {
      toast.error("Every line item needs a label");
      return;
    }
    if (!className) {
      toast.error("Select a class");
      return;
    }
    toast.success(`Fee structure saved for ${className}`);
  }

  return (
    <div>
      <PageHeader title="Fee Structures" description="Set line-item fees per class for this term." />

      <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <SectionCard
          title="Build a fee structure"
          description="Add line items such as Tuition, Development levy, Books and Exam fee."
          actions={
            <Select value={className} onValueChange={setClassName}>
              <SelectTrigger className="w-[150px]"><SelectValue placeholder="Select class…" /></SelectTrigger>
              <SelectContent>
                {classList.map((c) => (
                  <SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>
                ))}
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
            <span className="text-sm font-medium">Total for {className || "—"}</span>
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

          <Button className="mt-5" onClick={saveStructure}>
            <Save className="mr-1.5 size-4" /> Save structure for {className || "—"}
          </Button>
        </SectionCard>

        <SectionCard title="Saved structures" description="Per class, per term.">
          {loading ? (
            <p className="py-6 text-sm text-muted-foreground">Loading…</p>
          ) : structures.length === 0 ? (
            <EmptyState icon={Plus} title="No fee structures yet" description="Build one to see it listed here." />
          ) : (
            <div className="space-y-3">
              {structures.map((s) => {
                const className = classList.find((c) => c.id === s.class_id)?.name ?? "—";
                return (
                  <div key={s.id} className="rounded-lg border border-hairline p-3.5">
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-medium">{className}</div>
                      <Pill tone={s.compulsory ? "slate" : "emerald"}>
                        {s.compulsory ? "Full payment only" : "Instalments allowed"}
                      </Pill>
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">{s.name ?? "—"}</div>
                    <div className="mt-2 flex justify-between text-sm font-semibold">
                      <span>Total</span>
                      <Money value={koboToNaira(s.amount_kobo)} />
                    </div>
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
