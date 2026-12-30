import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";

import { PageHeader, Panel } from "@/components/teacher/Shell";
import { MyExamTimetable, TeacherClassTimetable } from "@/components/timetable/MyTimetableViews";

export const Route = createFileRoute("/teacher/timetable")({
  head: () => ({ meta: [{ title: "My Timetable — SchoolPay Lite" }] }),
  component: Page,
});

function Page() {
  const [tab, setTab] = useState<"class" | "exam">("class");
  return (
    <>
      <PageHeader title="My timetable" description="Your lessons for the week, and the exam timetable once it is published." />
      <div role="tablist" className="mt-4 flex gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1 text-sm">
        {([["class", "My lessons"], ["exam", "Exam timetable"]] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`flex-1 rounded-lg px-3 py-2 font-medium ${tab === k ? "bg-white shadow-sm" : "text-slate-500"}`}>{l}</button>
        ))}
      </div>
      <Panel className="mt-4">{tab === "class" ? <TeacherClassTimetable /> : <MyExamTimetable />}</Panel>
    </>
  );
}
