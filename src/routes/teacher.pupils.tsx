import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { EmptyState, Mono, Notice, PageHeader, Panel } from "@/components/teacher/Shell";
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
import {
  generateLinkCode,
  generateStudentId,
  initialPupils,
  useMockFlags,
  type Pupil,
} from "@/lib/teacher-mock";

export const Route = createFileRoute("/teacher/pupils")({
  head: () => ({
    meta: [
      { title: "Pupils — SchoolPay Lite" },
      {
        name: "description",
        content: "Pupil records for your classes, with student IDs and parent linking codes.",
      },
      { property: "og:title", content: "Pupils — SchoolPay Lite" },
      {
        property: "og:description",
        content: "Pupil records for your classes, with student IDs and parent linking codes.",
      },
    ],
  }),
  component: PupilsPage,
});

const classes = ["Primary 5A", "Primary 5B", "Primary 6A"];

function PupilsPage() {
  const flags = useMockFlags();
  const [pupils, setPupils] = useState<Pupil[]>(initialPupils);
  const [filter, setFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [newName, setNewName] = useState("");
  const [newClass, setNewClass] = useState("Primary 5A");
  const [created, setCreated] = useState<Pupil | null>(null);

  const visible = useMemo(
    () =>
      pupils.filter(
        (p) =>
          (filter === "all" || p.className === filter) &&
          p.name.toLowerCase().includes(query.trim().toLowerCase()),
      ),
    [pupils, filter, query],
  );

  function addPupil() {
    if (!newName.trim()) {
      toast.error("Enter the pupil's full name first.");
      return;
    }
    const pupil: Pupil = {
      id: `p${Date.now()}`,
      studentId: generateStudentId(),
      name: newName.trim(),
      className: newClass,
      house: "Unassigned",
      guardian: "Not linked yet",
      linkCode: generateLinkCode(),
      hasStudentLogin: false,
    };
    setPupils((prev) => [pupil, ...prev]);
    setCreated(pupil);
    setNewName("");
    toast.success("Pupil added", {
      description: `${pupil.name} · ${pupil.studentId}`,
    });
  }

  return (
    <>
      <PageHeader
        title="Pupils"
        description="Pupils in the classes you teach. Records here are read-only unless you are the class teacher."
      />

      {flags.isClassTeacher ? (
        <Panel
          title="Add a pupil"
          hint="A Student ID and a parent linking code are generated automatically."
          className="mb-6"
        >
          <div className="grid gap-4 sm:grid-cols-[1fr_200px_auto] sm:items-end">
            <div>
              <Label htmlFor="pupil-name" className="text-xs text-slate-muted">
                Pupil full name
              </Label>
              <Input
                id="pupil-name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Chinaza Okeke"
                className="mt-2 bg-parchment/60"
              />
            </div>
            <div>
              <Label className="text-xs text-slate-muted">Class</Label>
              <Select value={newClass} onValueChange={setNewClass}>
                <SelectTrigger className="mt-2 bg-parchment/60">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {classes.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button onClick={addPupil} className="bg-ink-navy hover:bg-ink-navy-soft">
              Add pupil
            </Button>
          </div>

          {created ? (
            <div className="mt-5 rounded-xl border border-brass/35 bg-brass/10 p-5">
              <p className="font-display text-base text-ink-navy">{created.name} added</p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-slate-muted">Student ID</p>
                  <Mono className="text-base text-ink-navy">{created.studentId}</Mono>
                </div>
                <div>
                  <p className="text-xs text-slate-muted">Parent linking code</p>
                  <Mono className="text-base text-ink-navy">{created.linkCode}</Mono>
                </div>
              </div>
              <p className="mt-4 text-xs text-slate-muted">
                Give the linking code to the parent — they enter it once to connect to this pupil.
              </p>
              <div className="mt-4">
                <Button disabled variant="outline" size="sm">
                  Create student login
                </Button>
                <span className="ml-3 text-xs text-slate-muted">
                  Handled in the Student Portal build.
                </span>
              </div>
            </div>
          ) : null}
        </Panel>
      ) : (
        <Notice tone="gold">
          You are viewing pupils as a subject teacher. Adding pupils and creating student logins is
          reserved for the class teacher of each class.
        </Notice>
      )}

      <Panel
        title="Pupil register"
        hint={`${visible.length} shown`}
        className="mt-6"
        action={
          <div className="flex flex-wrap gap-2">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name"
              className="h-9 w-40 bg-parchment/60"
            />
            <Select value={filter} onValueChange={setFilter}>
              <SelectTrigger className="h-9 w-[150px] bg-parchment/60">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All classes</SelectItem>
                {classes.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        }
      >
        {visible.length === 0 ? (
          <EmptyState
            title="No pupils match this view"
            body="Try clearing the search or switching class. New pupils you add appear here immediately."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="hairline-rows w-full text-left text-sm">
              <thead>
                <tr className="border-b border-hairline text-xs uppercase tracking-[0.1em] text-slate-muted">
                  <th className="pb-3 pr-4 font-medium">Pupil</th>
                  <th className="pb-3 pr-4 font-medium">Student ID</th>
                  <th className="pb-3 pr-4 font-medium">Class</th>
                  <th className="pb-3 pr-4 font-medium">House</th>
                  <th className="pb-3 pr-4 font-medium">Guardian</th>
                  <th className="pb-3 pr-4 font-medium">Link code</th>
                  <th className="pb-3 font-medium">Student login</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((p) => (
                  <tr key={p.id} className="transition-colors hover:bg-parchment/60">
                    <td className="py-3 pr-4 text-ink-navy">{p.name}</td>
                    <td className="py-3 pr-4">
                      <Mono className="text-ink-navy">{p.studentId}</Mono>
                    </td>
                    <td className="py-3 pr-4 text-slate-muted">{p.className}</td>
                    <td className="py-3 pr-4 text-slate-muted">{p.house}</td>
                    <td className="py-3 pr-4 text-slate-muted">{p.guardian}</td>
                    <td className="py-3 pr-4">
                      <Mono className="text-slate-muted">{p.linkCode}</Mono>
                    </td>
                    <td className="py-3">
                      {p.hasStudentLogin ? (
                        <span className="text-xs text-emerald-deep">Active</span>
                      ) : (
                        <Button disabled variant="outline" size="sm" className="h-7 text-xs">
                          Create student login
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}
