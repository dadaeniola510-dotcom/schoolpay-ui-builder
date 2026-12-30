import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";

import { PageHeader } from "@/components/student/StudentShell";
import { FamilyClassTimetable, MyExamTimetable } from "@/components/timetable/MyTimetableViews";

export const Route = createFileRoute("/student/timetable")({
  head: () => ({ meta: [{ title: "Timetable — SchoolPay Lite" }] }),
  component: Page,
});

function Page() {
  const [tab, setTab] = useState<"class" | "exam">("class");
  return (
    <div>
      <PageHeader title="Timetable" description="Your lessons this week and your exam dates." />
      <div role="tablist" className="mt-4 flex gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1 text-sm">
        {([["class", "Class timetable"], ["exam", "Exam timetable"]] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`flex-1 rounded-lg px-3 py-2 font-medium ${tab === k ? "bg-white shadow-sm" : "text-slate-500"}`}>{l}</button>
        ))}
      </div>
      <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">{tab === "class" ? <FamilyClassTimetable /> : <MyExamTimetable />}</div>
    </div>
  );
}
