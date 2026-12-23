import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { Flag, Plus } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth-context";
import { createHouse, useSchoolHouses, useSchoolPupils } from "@/lib/supabase-data";
import { getSupabase } from "@/lib/supabase";

export const Route = createFileRoute("/principal/house-system")({
  head: () => ({
    meta: [
      { title: "House System — SchoolPay Lite" },
      { name: "description", content: "Enable and manage the school's house system and leaderboard." },
      { property: "og:title", content: "House System — SchoolPay Lite" },
      { property: "og:description", content: "Enable and manage the school's house system and leaderboard." },
    ],
  }),
  component: HouseSystemPage,
});

const HOUSE_SWATCHES = [
  { name: "Navy", value: "#12213b" },
  { name: "Gold", value: "#b8935b" },
  { name: "Emerald", value: "#0f766e" },
  { name: "Crimson", value: "#9f1239" },
  { name: "Indigo", value: "#4338ca" },
  { name: "Slate", value: "#475569" },
];

function HouseSystemPage() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: houses, loading: housesLoading, reload: reloadHouses } = useSchoolHouses(schoolId);
  const { data: pupils, loading: pupilsLoading } = useSchoolPupils(schoolId);
  const [forceOn, setForceOn] = useState(false);

  
  // The house system counts as on once at least one house exists (same rule the teacher and parent screens use).
  const enabled = forceOn || (houses ?? []).length > 0;
  const [assignments, setAssignments] = useState<Record<string, string>>({});
  const [name, setName] = useState("");
  const [color, setColor] = useState(HOUSE_SWATCHES[0]!.value);

  function toggle(next: boolean) {
    if (!next && (houses ?? []).length > 0) {
      toast.error("Delete all houses first to switch the house system off.");
      return;
    }
    setForceOn(next);
  }

  async function assignHouse(pupilId: string, houseId: string) {
    setAssignments((prev) => ({ ...prev, [pupilId]: houseId }));
    const sb = getSupabase();
    if (!sb) return;
    const { error } = await sb
      .from("pupils")
      .update({ house_id: houseId === "unassigned" ? null : houseId })
      .eq("id", pupilId);
    if (error) {
      setAssignments((prev) => {
        const n = { ...prev };
        delete n[pupilId];
        return n;
      });
      toast.error(error.message);
      return;
    }
    toast.success("House saved");
  }

  async function addHouse() {
    if (!name.trim()) {
      toast.error("Enter a house name");
      return;
    }
    if (!schoolId) {
      toast.error("Your account isn't linked to a school.");
      return;
    }
    try {
      await createHouse(schoolId, name.trim(), color);
      setName("");
      toast.success(`House "${name.trim()}" created`);
      reloadHouses();
    } catch (err: any) {
      toast.error(err?.message ?? "Could not create house");
    }
  }

  const sortedHouses = [...(houses ?? [])].sort((a, b) => b.points - a.points);
  const maxPoints = Math.max(...(houses ?? []).map((h) => h.points), 1);

  return (
    <div>
      <PageHeader title="House System" description="Organise pupils into houses for inter-house competitions and points." />

      <SectionCard title="House system status">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm text-foreground">
              Turn on the house system to group pupils into competing houses, assign points, and track a leaderboard
              throughout the term. Switching off is only possible while there are no houses.
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              This is off by default — enable it only if your school runs an inter-house programme.
            </p>
          </div>
          <div className="flex flex-shrink-0 items-center gap-2.5">
            <span className="text-xs font-medium text-muted-foreground">{enabled ? "Enabled" : "Disabled"}</span>
            <Switch checked={enabled} onCheckedChange={toggle} />
          </div>
        </div>
      </SectionCard>

      {enabled ? (
        <div className="mt-6 space-y-6">
          <SectionCard title="Create a house" description="Give it a name and pick a colour.">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label className="text-xs font-medium text-muted-foreground">House name</label>
                <Input className="mt-1" placeholder="e.g. Falcon" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Colour</label>
                <div className="mt-1 flex items-center gap-1.5">
                  {HOUSE_SWATCHES.map((s) => (
                    <button
                      key={s.value}
                      title={s.name}
                      onClick={() => setColor(s.value)}
                      className={cn(
                        "size-7 rounded-full border-2 transition-transform",
                        color === s.value ? "scale-110 border-navy" : "border-transparent",
                      )}
                      style={{ backgroundColor: s.value }}
                    />
                  ))}
                </div>
              </div>
              <Button onClick={addHouse}>
                <Plus className="mr-1 size-3.5" /> Add house
              </Button>
            </div>
          </SectionCard>

          <SectionCard title="Leaderboard" description="Ranked by total points this term.">
            {housesLoading ? (
              <p className="py-6 text-sm text-muted-foreground">Loading…</p>
            ) : sortedHouses.length === 0 ? (
              <EmptyState icon={Flag} title="No houses yet" description="Create a house above to start the leaderboard." />
            ) : (
              <div className="space-y-3">
                {sortedHouses.map((h, i) => (
                  <div key={h.id} className="flex items-center gap-3">
                    <span className="numeric w-5 text-sm font-semibold text-muted-foreground">{i + 1}</span>
                    <span className="size-3 flex-shrink-0 rounded-full" style={{ backgroundColor: h.colour ?? "#475569" }} />
                    <span className="w-28 flex-shrink-0 text-sm font-medium">{h.name}</span>
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${(h.points / maxPoints) * 100}%`, backgroundColor: h.colour ?? "#475569" }}
                      />
                    </div>
                    <span className="numeric w-16 flex-shrink-0 text-right text-sm font-semibold">{h.points}</span>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>

          <SectionCard title="Assign pupils to houses" description="Allocate pupils from the roster into a house.">
            {(houses ?? []).length === 0 ? (
              <EmptyState icon={Flag} title="No houses yet" description="Create a house above before assigning pupils." />
            ) : pupilsLoading ? (
              <p className="py-6 text-sm text-muted-foreground">Loading pupils…</p>
            ) : !pupils || pupils.length === 0 ? (
              <EmptyState icon={Flag} title="No pupils yet" description="Pupils will appear here once they're added." />
            ) : (
              <div className="space-y-2">
                {pupils.map((p) => (
                  <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-hairline px-3.5 py-2.5">
                    <div>
                      <div className="text-sm font-medium">{p.first_name} {p.last_name}</div>
                      <div className="text-xs text-muted-foreground">{p.admission_no ?? "—"}</div>
                    </div>
                    <Select
                      value={assignments[p.id] ?? p.house_id ?? "unassigned"}
                      onValueChange={(v) => void assignHouse(p.id, v)}
                    >
                      <SelectTrigger className="w-[160px]"><SelectValue placeholder="Assign house" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="unassigned">Unassigned</SelectItem>
                        {(houses ?? []).map((h) => (
                          <SelectItem key={h.id} value={h.id}>{h.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>
      ) : null}
    </div>
  );
}
