import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState, useEffect } from "react";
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
import { useAuth } from "@/lib/auth-context";
import { useClasses, useSchoolPupils, useReportCardSettings, useSubjects, useTeacherFlags } from "@/lib/supabase-data";
import { waecGrade, TRAIT_CATEGORIES } from "@/lib/dashboard-utils";
import { getScoresServer, saveScoresServer } from "@/lib/teacher-records.server";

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
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: classes } = useClasses(schoolId);
  const { data: pupils, loading } = useSchoolPupils(schoolId);
  const { data: settings } = useReportCardSettings(schoolId);
  const { data: allSubjects } = useSubjects(schoolId);
  const flags = useTeacherFlags(schoolId, session?.userId ?? null);

  // Only show subjects this teacher is assigned to
  const assignedSubjects = (allSubjects ?? []).filter((s) =>
    flags.assignedSubjectIds.includes(s.id),
  );

  const gradingSplit = {
    ca: settings?.ca_weight ?? 40,
    exam: settings?.exam_weight ?? 60,
  };

  const [classId, setClassId] = useState("");
  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const [traits, setTraits] = useState<Record<string, number>>({});
  const [subjectId, setSubjectId] = useState("");
  const [busy, setBusy] = useState<"save" | "submit" | null>(null);

  // Scope to assigned class only (or all classes if no class assigned but has subjects)
  const allClasses = classes ?? [];
  const classList = flags.assignedClassId
    ? allClasses.filter((c) => c.id === flags.assignedClassId)
    : allClasses;
  const selectedClass = classList.find((c) => c.id === classId) ?? classList[0];
  const roster = (pupils ?? []).filter((p) => !selectedClass || p.class_id === selectedClass.id);

  const activeSubject = assignedSubjects.find((x) => x.id === subjectId) ?? assignedSubjects[0];

  // Load scores already saved for this class + subject (current term).
  useEffect(() => {
    if (!selectedClass?.id || !activeSubject?.id) return;
    let live = true;
    getScoresServer({ data: { classId: selectedClass.id, subjectId: activeSubject.id } })
      .then((r) => {
        if (live) setEntries(r.ok ? r.scores : {});
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [selectedClass?.id, activeSubject?.id]);

  async function persist(submit: boolean) {
    if (!selectedClass || !activeSubject) {
      toast.error("Pick a class and one of your subjects first.");
      return;
    }
    setBusy(submit ? "submit" : "save");
    try {
      const r = await saveScoresServer({
        data: {
          classId: selectedClass.id,
          subjectId: activeSubject.id,
          submit,
          rows: roster.map((p) => ({ pupilId: p.id, ca: entries[p.id]?.ca ?? "", exam: entries[p.id]?.exam ?? "" })),
        },
      });
      if (!r.ok) toast.error(r.error);
      else if (submit)
        toast.success("Submitted to the principal", {
          description: `${activeSubject.name} · ${selectedClass.name}: ${r.saved} pupils scored. Report cards are ready for review.`,
        });
      else toast.success("Scores saved", { description: `${r.saved} pupils saved for ${activeSubject.name}.` });
    } catch (e: any) {
      toast.error(e?.message ?? "Could not save scores.");
    } finally {
      setBusy(null);
    }
  }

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
        description="You can only enter scores for the classes assigned to you."
        action={
          <Select value={classId || (selectedClass?.id ?? "")} onValueChange={setClassId}>
            <SelectTrigger className="h-10 w-[260px] bg-pure-white">
              <SelectValue placeholder="Select class…" />
            </SelectTrigger>
            <SelectContent>
              {classList.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />

      <Notice>
        Configured split: <Mono>CA {gradingSplit.ca}</Mono> +{" "}
        <Mono>Exam {gradingSplit.exam}</Mono> = <Mono>100</Mono>. Grades follow the WAEC band and
        update as you type.
      </Notice>

      {assignedSubjects.length > 0 ? (
        <div className="my-4 flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-muted">Your subjects:</span>
          {assignedSubjects.map((s) => (
            <button
              type="button"
              key={s.id}
              onClick={() => setSubjectId(s.id)}
              className={`rounded-full px-2.5 py-1 text-xs font-medium text-ink-navy ${
                activeSubject?.id === s.id ? "bg-brass" : "bg-brass/15 hover:bg-brass/30"
              }`}
            >
              {s.name}{s.code ? ` (${s.code})` : ""}
            </button>
          ))}
        </div>
      ) : (
        <Notice tone="gold">
          You have no subjects assigned. Ask your principal to assign subjects to unlock score entry.
        </Notice>
      )}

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

      <Panel title="Score sheet" hint={`${selectedClass?.name ?? "—"} · ${activeSubject?.name ?? "pick a subject"}`}>
        {loading ? (
          <p className="py-6 text-sm text-slate-muted">Loading pupils…</p>
        ) : rows.length === 0 ? (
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
                {rows.map((r) => {
                  const name = [r.pupil.first_name, r.pupil.last_name].filter(Boolean).join(" ") || "—";
                  return (
                    <tr key={r.pupil.id} className="transition-colors hover:bg-parchment/60">
                      <td className="py-3 pr-4">
                        <p className="text-ink-navy">{name}</p>
                        <Mono className="text-xs text-slate-muted">{r.pupil.admission_no ?? "—"}</Mono>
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
                            <span className="text-xs text-slate-muted">{r.remark}</span>
                          </span>
                        ) : (
                          <span className="text-xs text-slate-muted">Awaiting scores</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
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
          {TRAIT_CATEGORIES.map((trait) => (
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
          Save as often as you like. Submitting sends the scores to the principal, who reviews and publishes the report cards.
        </p>
        <div className="flex gap-2">
          <Button variant="outline" disabled={busy !== null || !activeSubject} onClick={() => void persist(false)}>
            {busy === "save" ? "Saving…" : "Save scores"}
          </Button>
          <Button
            className="bg-brass text-ink-navy hover:bg-brass-soft"
            disabled={busy !== null || !activeSubject}
            onClick={() => void persist(true)}
          >
            {busy === "submit" ? "Submitting…" : "Submit to Principal"}
          </Button>
        </div>
      </div>
    </>
  );
}
