import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, Loader2 } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard } from "@/components/dashboard/primitives";
import { AvailabilityEditor } from "@/components/timetable/AvailabilityEditor";
import { BellScheduleEditor } from "@/components/timetable/BellScheduleEditor";
import { ClassSubjectsEditor } from "@/components/timetable/ClassSubjectsEditor";
import { ExamTimetableManager } from "@/components/timetable/ExamTimetableManager";
import { TimetableBuilder } from "@/components/timetable/TimetableBuilder";
import { getTimetableSetupServer, type TimetableSetup } from "@/lib/timetable.server";

export const Route = createFileRoute("/principal/timetable")({
  head: () => ({ meta: [{ title: "Timetable — SchoolPay Lite" }] }),
  component: TimetablePage,
});

type Step = "day" | "subjects" | "teachers" | "build";

function TimetablePage() {
  const [tab, setTab] = useState<"class" | "exam">("class");
  const [step, setStep] = useState<Step>("day");
  const [setup, setSetup] = useState<TimetableSetup | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await getTimetableSetupServer({ data: {} }).catch(() => null);
    if (!r || !r.ok) setErr(r && !r.ok ? r.error : "Could not load.");
    else {
      setErr(null);
      setSetup(r);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  // Open on the first step that still needs doing.
  const [picked, setPicked] = useState(false);
  useEffect(() => {
    if (!setup || picked) return;
    setPicked(true);
    if (setup.periods.length === 0) setStep("day");
    else if (setup.classSubjects.length === 0) setStep("subjects");
    else setStep("build");
  }, [setup, picked]);

  const steps: { key: Step; label: string; done: boolean }[] = [
    { key: "day", label: "1. School day", done: (setup?.periods.length ?? 0) > 0 },
    { key: "subjects", label: "2. Classes & subjects", done: (setup?.classSubjects.length ?? 0) > 0 },
    { key: "teachers", label: "3. Teacher times (optional)", done: (setup?.unavailable.length ?? 0) > 0 },
    { key: "build", label: "4. Timetable", done: (setup?.slotCount ?? 0) > 0 },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="Timetable" description="Build the class timetable and the exam timetable. No teacher is ever booked in two places at once." />

      <div role="tablist" className="flex gap-1 rounded-xl border border-hairline bg-secondary/40 p-1 text-sm">
        {([["class", "Class timetable"], ["exam", "Exam timetable"]] as const).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`flex-1 rounded-lg px-3 py-2 font-medium transition ${tab === k ? "bg-card shadow-sm" : "text-muted-foreground"}`}>
            {label}
          </button>
        ))}
      </div>

      {err ? <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{err}</div> : null}
      {!setup && !err ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading…</p> : null}

      {setup && tab === "exam" ? (
        <SectionCard title="Exam timetable">
          <div className="p-5"><ExamTimetableManager setup={setup} /></div>
        </SectionCard>
      ) : null}

      {setup && tab === "class" ? (
        <>
          <nav className="flex flex-wrap gap-2">
            {steps.map((s) => (
              <button key={s.key} onClick={() => setStep(s.key)} className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${step === s.key ? "border-navy bg-navy text-navy-foreground" : "border-hairline bg-card text-muted-foreground"}`}>
                {s.done ? <CheckCircle2 className="size-3.5 text-emerald" /> : null}
                {s.label}
              </button>
            ))}
          </nav>
          <SectionCard title={steps.find((s) => s.key === step)?.label.replace(/^\d\. /, "")}>
            <div className="p-5">
              {step === "day" ? <BellScheduleEditor key={setup.periods.map((p) => p.id).join()} periods={setup.periods} hasTimetable={setup.slotCount > 0} onSaved={load} /> : null}
              {step === "subjects" ? <ClassSubjectsEditor setup={setup} onSaved={load} /> : null}
              {step === "teachers" ? <AvailabilityEditor setup={setup} onSaved={load} /> : null}
              {step === "build" ? <TimetableBuilder setup={setup} onChanged={load} /> : null}
            </div>
          </SectionCard>
        </>
      ) : null}
    </div>
  );
}
