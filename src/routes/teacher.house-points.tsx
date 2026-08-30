import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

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
import { initialHouseTotals, initialPupils, useMockFlags } from "@/lib/teacher-mock";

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
  const flags = useMockFlags();
  const [totals, setTotals] = useState(initialHouseTotals);
  const [awards, setAwards] = useState<Award[]>([]);
  const [pupilId, setPupilId] = useState(initialPupils[0]?.id ?? "");
  const [points, setPoints] = useState("5");
  const [reason, setReason] = useState("");

  if (!flags.houseSystemEnabled) {
    return (
      <>
        <PageHeader title="House points" />
        <LockedCard
          title="The house system is switched off"
          body="This school has not enabled houses. Turn on the mock House System control in the sidebar to preview this screen."
        />
      </>
    );
  }

  const leader = [...totals].sort((a, b) => b.points - a.points)[0];

  function award() {
    const pupil = initialPupils.find((p) => p.id === pupilId);
    const value = Number(points) || 0;
    if (!pupil || value <= 0) {
      toast.error("Pick a pupil and a point value above zero.");
      return;
    }
    setTotals((prev) =>
      prev.map((t) => (t.house === pupil.house ? { ...t, points: t.points + value } : t)),
    );
    setAwards((prev) => [
      {
        id: `aw${Date.now()}`,
        pupil: pupil.name,
        house: pupil.house,
        points: value,
        reason: reason.trim() || "Good conduct",
      },
      ...prev,
    ]);
    setReason("");
    toast.success(`${value} points to ${pupil.house} House`, { description: pupil.name });
  }

  return (
    <>
      <PageHeader
        title="House points"
        description="Recognise good work on the spot. Totals update for the whole school."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {totals.map((t) => (
          <div
            key={t.house}
            className={`rounded-2xl border bg-pure-white p-5 shadow-card transition-transform duration-200 hover:-translate-y-0.5 ${
              t.house === leader?.house ? "border-brass" : "border-hairline"
            }`}
          >
            <div className="flex items-center justify-between">
              <p className="font-display text-lg text-ink-navy">{t.house}</p>
              {t.house === leader?.house ? (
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

      <Panel title="Award points" className="mt-6">
        <div className="grid gap-4 sm:grid-cols-[1fr_120px_1fr_auto] sm:items-end">
          <div>
            <Label className="text-xs text-slate-muted">Pupil</Label>
            <Select value={pupilId} onValueChange={setPupilId}>
              <SelectTrigger className="mt-2 bg-parchment/60">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {initialPupils.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name} — {p.house}
                  </SelectItem>
                ))}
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
