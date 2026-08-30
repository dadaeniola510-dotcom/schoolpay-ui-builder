import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Star } from "lucide-react";
import { toast } from "sonner";

import { EmptyState, Mono, Notice, PageHeader, Panel } from "@/components/teacher/Shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  assignments,
  gradingSplit,
  initialPupils,
  traitCategories,
  waecGrade,
} from "@/lib/teacher-mock";

export const Route = createFileRoute("/teacher/scores")({
  head: () => ({
    meta: [
      { title: "Scores & Report Cards — SchoolPay Lite" },
      {
        name: "description",
        content: "Enter CA and exam scores, see WAEC grades calculated live, and submit to the principal.",
      },
      { property: "og:title", content: "Scores & Report Cards — SchoolPay Lite" },
      {
        property: "og:description",
        content: "Enter CA and exam scores, see WAEC grades calculated live, and submit to the principal.",
      },
    ],
  }),
  component: ScoresPage,
});

type Entry = { ca: string; exam: string };

function ScoresPage() {
  const [pairId, setPairId] = useState(assignments[0]?.id ?? "");
  const pair = assignments.find((a) => a.id === pairId) ?? assignments[0];
  const roster = initialPupils.filter((p) => p.className === pair?.className);

  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const [traits, setTraits] = useState<Record<string, number>>({});

  function setScore(id: string, field: keyof Entry, raw: string) {
    const max = field === "ca" ? gradingSplit.ca : gradingSplit.exam;
    const clean = raw === "" ? "" : String(Math.max(0, Math.min(max, Number(raw) || 0)));
    setEntries((prev) => ({ ...prev, [id]: { ca: "", exam: "", ...prev[id], [field]: clean } }));
  }

  const rows = useMemo(
    () =>
      roster.map((p) => {
        const e = entries[p.id] ?? { ca: "", exam: "" };
        const filled = e.ca !== "" || e.exam !== "";
        const total = (Number(e.ca) || 0) + (Number(e.exam) || 0);
        return { pupil: p, entry: e, filled, total, ...waecGrade(total) };
      }),
    [roster, entries],
  );

  const completed = rows.filter((r) => r.entry.ca !== "" && r.entry.exam !== "").length;
  const classAverage = completed
    ? Math.round(rows.filter((r) => r.filled).reduce((s, r) => s + r.total, 0) / completed)
    : 0;

  return (
    <>
      <PageHeader
        title="Scores & report cards"
        description="You can only enter scores for the class and subject pairs assigned to you."
        action={
          <Select value={pairId} onValueChange={setPairId}>
            <SelectTrigger className="h-10 w-[260px] bg-pure-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {assignments.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.className} · {a.subject}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />

      <Notice>
        Configured split for this subject: <Mono>CA {gradingSplit.ca}</Mono> +{" "}
        <Mono>Exam {gradingSplit.exam}</Mono> = <Mono>100</Mono>. Grades follow the WAEC band and
        update as you type.
      </Notice>

      <div className="my-6 grid gap-3 sm:grid-cols-3">
        {[
          { label: "Pupils", value: roster.length },
          { label: "Completed entries", value: `${completed}/${roster.length}` },
          { label: "Class average", value: `${classAverage}%` },
        ].map((s) => (
          <div
            key={s.label}
            className="rounded-xl border border-hairline bg-pure-white px-5 py-4 shadow-card"
          >
            <p className="text-xs uppercase tracking-[0.12em] text-slate-muted">{s.label}</p>
            <Mono className="mt-1 block text-xl text-ink-navy">{s.value}</Mono>
          </div>
        ))}
      </div>

      <Panel title="Score sheet" hint={`${pair?.className} · ${pair?.subject}`}>
        {rows.length === 0 ? (
          <EmptyState
            title="No pupils to mark yet"
            body="Once pupils are enrolled in this class, their score rows appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="hairline-rows w-full text-left text-sm">
              <thead>
                <tr className="border-b border-hairline text-xs uppercase tracking-[0.1em] text-slate-muted">
                  <th className="pb-3 pr-4 font-medium">Pupil</th>
                  <th className="pb-3 pr-4 font-medium">CA / {gradingSplit.ca}</th>
                  <th className="pb-3 pr-4 font-medium">Exam / {gradingSplit.exam}</th>
                  <th className="pb-3 pr-4 font-medium">Total</th>
                  <th className="pb-3 font-medium">Grade</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.pupil.id} className="transition-colors hover:bg-parchment/60">
                    <td className="py-3 pr-4">
                      <p className="text-ink-navy">{r.pupil.name}</p>
                      <Mono className="text-xs text-slate-muted">{r.pupil.studentId}</Mono>
                    </td>
                    <td className="py-3 pr-4">
                      <Input
                        inputMode="numeric"
                        value={r.entry.ca}
                        onChange={(e) => setScore(r.pupil.id, "ca", e.target.value)}
                        placeholder="—"
                        className="font-numeric h-9 w-20 bg-parchment/60"
                      />
                    </td>
                    <td className="py-3 pr-4">
                      <Input
                        inputMode="numeric"
                        value={r.entry.exam}
                        onChange={(e) => setScore(r.pupil.id, "exam", e.target.value)}
                        placeholder="—"
                        className="font-numeric h-9 w-20 bg-parchment/60"
                      />
                    </td>
                    <td className="py-3 pr-4">
                      <Mono className="text-base text-ink-navy">{r.filled ? `${r.total}%` : "—"}</Mono>
                    </td>
                    <td className="py-3">
                      {r.filled ? (
                        <span className="inline-flex items-center gap-2">
                          <Mono className="rounded-md bg-ink-navy px-2 py-0.5 text-xs text-parchment">
                            {r.grade}
                          </Mono>
                          <span className="text-xs text-slate-muted">{r.label}</span>
                        </span>
                      ) : (
                        <span className="text-xs text-slate-muted">Awaiting scores</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel
        title="Behaviour & traits"
        hint="Rate each trait from 1 to 5 for the class report card."
        className="mt-6"
      >
        <ul className="space-y-4">
          {traitCategories.map((trait) => (
            <li key={trait} className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm text-ink-navy">{trait}</span>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => {
                  const active = (traits[trait] ?? 0) >= n;
                  return (
                    <button
                      key={n}
                      type="button"
                      aria-label={`${trait}: ${n} of 5`}
                      onClick={() => setTraits((prev) => ({ ...prev, [trait]: n }))}
                      className="rounded-md p-1 transition-transform duration-200 hover:scale-110"
                    >
                      <Star
                        className={`size-5 ${
                          active ? "fill-brass text-brass" : "text-slate-muted/40"
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </li>
          ))}
        </ul>
      </Panel>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-hairline bg-pure-white p-6 shadow-card">
        <p className="max-w-md text-xs text-slate-muted">
          Submitting locks this sheet for review. The principal can return it to you for corrections.
        </p>
        <Button
          className="bg-brass text-ink-navy hover:bg-brass-soft"
          onClick={() =>
            toast.success("Submitted to the principal", {
              description: `${pair?.className} · ${pair?.subject} — ${completed} of ${roster.length} pupils scored.`,
            })
          }
        >
          Submit to Principal
        </Button>
      </div>
    </>
  );
}
