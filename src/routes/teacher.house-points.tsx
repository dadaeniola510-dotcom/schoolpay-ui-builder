import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { awardHousePointsServer } from "@/lib/teacher-records.server";

import { EmptyState, LockedCard, Mono, PageHeader, Panel } from "@/components/teacher/Shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/lib/auth-context";
import { useSchoolHouses, useSchoolPupils, useTeacherFlags } from "@/lib/supabase-data";

export const Route = createFileRoute("/teacher/house-points")({
  head: () => ({
    meta: [
      { title: "House Points — SchoolPay Lite" },
      { name: "description", content: "Award house points and follow the running house totals." },
      { property: "og:title", content: "House Points — SchoolPay Lite" },
      {
        property: "og:description",
        content: "Award house points and follow the running house totals.",
      },
    ],
  }),
  component: HousePointsPage,
});

type Award = { id: string; pupil: string; house: string; points: number; reason: string };

function HousePointsPage() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: houses, loading: housesLoading, reload: reloadHouses } = useSchoolHouses(schoolId);
  const { data: pupils } = useSchoolPupils(schoolId);
  const flags = useTeacherFlags(schoolId, session?.userId ?? null);

  const [awards, setAwards] = useState<Award[]>([]);
  const [pupilId, setPupilId] = useState("");
  const [points, setPoints] = useState("5");
  const [reason, setReason] = useState("");

  if (!flags.houseSystemEnabled) {
    return (
      <>
        <PageHeader title="House points" />
        <LockedCard
          title="The house system is switched off"
          body="This school has not enabled houses."
        />
      </>
    );
  }

  const houseList = houses ?? [];
  const pupilList = (pupils ?? []).filter((p) => p.house_id);
  const leader = [...houseList].sort((a, b) => b.points - a.points)[0];

  async function award() {
    const pupil = pupilList.find((p) => p.id === pupilId);
    const value = Number(points) || 0;
    if (!pupil || value <= 0) {
      toast.error("Pick a pupil and a point value above zero.");
      return;
    }
    const house = houseList.find((h) => h.id === pupil.house_id);
    const pupilName = [pupil.first_name, pupil.last_name].filter(Boolean).join(" ") || "—";
    try {
      const r = await awardHousePointsServer({ data: { pupilId: pupil.id, points: value, reason: reason.trim() } });
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
    } catch (e: any) {
      toast.error(e?.message ?? "Could not save the points.");
      return;
    }
    reloadHouses();
    setAwards((prev) => [
      {
        id: `aw${Date.now()}`,
        pupil: pupilName,
        house: house?.name ?? "—",
        points: value,
        reason: reason.trim() || "Good conduct",
      },
      ...prev,
    ]);
    setReason("");
    toast.success(`${value} points to ${house?.name ?? "—"} House`, { description: pupilName });
  }

  return (
    <>
      <PageHeader
        title="House points"
        description="Recognise good work on the spot. Totals update for the whole school."
      />

      {housesLoading ? (
        <p className="py-6 text-sm text-slate-muted">Loading houses…</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {houseList.map((t) => (
            <div
              key={t.id}
              className={`rounded-2xl border bg-pure-white p-5 shadow-card transition-transform duration-200 hover:-translate-y-0.5 ${
                t.id === leader?.id ? "border-brass" : "border-hairline"
              }`}
            >
              <div className="flex items-center justify-between">
                <p className="font-display text-lg text-ink-navy">{t.name}</p>
                {t.id === leader?.id ? (
                  <span className="rounded-full bg-brass/15 px-2 py-0.5 text-[10px] text-ink-navy">
                    Leading
                  </span>
                ) : null}
              </div>
              <Mono className="mt-3 block text-2xl text-emerald-deep">{t.points}</Mono>
              <p className="mt-1 text-xs text-slate-muted">points this term</p>
            </div>
          ))}
        </div>
      )}

      <Panel title="Award points" className="mt-6">
        <div className="grid gap-4 sm:grid-cols-[1fr_120px_1fr_auto] sm:items-end">
          <div>
            <Label className="text-xs text-slate-muted">Pupil</Label>
            <Select value={pupilId} onValueChange={setPupilId}>
              <SelectTrigger className="mt-2 bg-parchment/60">
                <SelectValue placeholder="Select pupil…" />
              </SelectTrigger>
              <SelectContent>
                {pupilList.map((p) => {
                  const name = [p.first_name, p.last_name].filter(Boolean).join(" ") || "—";
                  const house = houseList.find((h) => h.id === p.house_id);
                  return (
                    <SelectItem key={p.id} value={p.id}>
                      {name} — {house?.name ?? "—"}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="hp-points" className="text-xs text-slate-muted">
              Points
            </Label>
            <Input
              id="hp-points"
              inputMode="numeric"
              value={points}
              onChange={(e) => setPoints(e.target.value)}
              className="font-numeric mt-2 bg-parchment/60"
            />
          </div>
          <div>
            <Label htmlFor="hp-reason" className="text-xs text-slate-muted">
              Reason
            </Label>
            <Input
              id="hp-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Helped a classmate"
              className="mt-2 bg-parchment/60"
            />
          </div>
          <Button onClick={award} className="bg-ink-navy hover:bg-ink-navy-soft">
            Award points
          </Button>
        </div>
      </Panel>

      <Panel title="Points you awarded today" className="mt-6">
        {awards.length === 0 ? (
          <EmptyState
            title="No points awarded yet today"
            body="Award points above and every entry you make appears here for the day."
          />
        ) : (
          <ul className="divide-y divide-hairline">
            {awards.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm text-ink-navy">{a.pupil}</p>
                  <p className="text-xs text-slate-muted">
                    {a.house} House · {a.reason}
                  </p>
                </div>
                <Mono className="text-base text-emerald-deep">+{a.points}</Mono>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
