import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Copy, Link as LinkIcon } from "lucide-react";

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
import { useAuth } from "@/lib/auth-context";
import { useAsync, useClasses } from "@/lib/supabase-data";
import { getSupabase } from "@/lib/supabase";
import { createStudentAccountServer } from "@/lib/student.server";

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

type PupilView = {
  id: string;
  admission_no: string | null;
  first_name: string | null;
  last_name: string | null;
  class_name: string | null;
  house_name: string | null;
  parent_id: string | null;
};

function PupilsPage() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;

  const { data: pupils, loading, reload } = useAsync<PupilView[]>(async () => {
    const sb = getSupabase();
    if (!sb || !schoolId) return [];
    const { data, error } = await sb
      .from("pupils")
      .select("id, admission_no, first_name, last_name, parent_id, classes(name), houses(name)")
      .eq("school_id", schoolId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []).map((row: any) => ({
      id: row.id,
      admission_no: row.admission_no,
      first_name: row.first_name,
      last_name: row.last_name,
      class_name: row.classes?.name ?? null,
      house_name: row.houses?.name ?? null,
      parent_id: row.parent_id,
    }));
  }, [schoolId]);

  const [filter, setFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [newFirst, setNewFirst] = useState("");
  const [newLast, setNewLast] = useState("");
  const [newClassId, setNewClassId] = useState("");
  const [created, setCreated] = useState<PupilView | null>(null);
  const [credentials, setCredentials] = useState<{ id: string; password: string } | null>(null);
  const [creating, setCreating] = useState(false);

  const { data: schoolClasses } = useClasses(schoolId);

  const parentSignupLink =
    typeof window !== "undefined" ? `${window.location.origin}/parent-signup` : "";

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    (pupils ?? []).forEach((p) => p.class_name && set.add(p.class_name));
    return Array.from(set).sort();
  }, [pupils]);

  const visible = useMemo(
    () =>
      (pupils ?? []).filter(
        (p) =>
          (filter === "all" || p.class_name === filter) &&
          `${p.first_name ?? ""} ${p.last_name ?? ""}`
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
      ),
    [pupils, filter, query],
  );

  async function addPupil() {
    if (!newFirst.trim()) {
      toast.error("Enter the pupil's first name.");
      return;
    }
    if (!newClassId) {
      toast.error("Select a class for the pupil.");
      return;
    }
    const sb = getSupabase();
    if (!sb || !schoolId) {
      toast.error("Database not configured.");
      return;
    }
    // Clear stale credentials from a previous student creation so the
    // teacher never sees the old password alongside a new Student ID.
    setCredentials(null);
    setCreated(null);
    const admissionNo = `SPL/${new Date().getFullYear().toString().slice(2)}/${Math.floor(
      1000 + Math.random() * 8999,
    )}`;
    const { data, error } = await sb
      .from("pupils")
      .insert({
        school_id: schoolId,
        first_name: newFirst.trim(),
        last_name: newLast.trim(),
        admission_no: admissionNo,
        class_id: newClassId,
        active: true,
      })
      .select("id, admission_no, first_name, last_name, parent_id")
      .single();
    if (error) {
      toast.error(error.message);
      return;
    }
    const selectedClass = (schoolClasses ?? []).find((c) => c.id === newClassId);
    const pupil: PupilView = {
      id: data.id,
      admission_no: data.admission_no,
      first_name: data.first_name,
      last_name: data.last_name,
      class_name: selectedClass?.name ?? null,
      house_name: null,
      parent_id: data.parent_id,
    };
    setCreated(pupil);
    setNewFirst("");
    setNewLast("");
    setNewClassId("");
    toast.success("Pupil added", { description: `${pupil.first_name} · ${pupil.admission_no}` });

    // Create the student auth account (synthetic email + auto-generated password)
    setCreating(true);
    const acct = await createStudentAccountServer({
      data: {
        pupilId: data.id,
        admissionNo: admissionNo,
        firstName: data.first_name ?? "",
        lastName: data.last_name ?? "",
        schoolId,
      },
    });
    setCreating(false);

    if (acct.ok) {
      setCredentials({ id: admissionNo, password: acct.password });
      toast.success("Student account created", {
        description: "Login credentials generated — share them with the student.",
      });
    } else {
      toast.error("Student account creation failed", { description: acct.error });
    }

    reload();
  }

  return (
    <>
      <PageHeader
        title="Pupils"
        description="Pupils in your school. Records here update in real time from the database."
      />

      <Panel
        title="Add a pupil"
        hint="A Student ID is generated automatically; parents link using it."
        className="mb-6"
      >
        <div className="grid gap-4 sm:grid-cols-[1fr_1fr_200px_auto] sm:items-end">
          <div>
            <Label htmlFor="pupil-first" className="text-xs text-slate-muted">
              First name
            </Label>
            <Input
              id="pupil-first"
              value={newFirst}
              onChange={(e) => setNewFirst(e.target.value)}
              placeholder="e.g. Chinaza"
              className="mt-2 bg-parchment/60"
            />
          </div>
          <div>
            <Label htmlFor="pupil-last" className="text-xs text-slate-muted">
              Last name
            </Label>
            <Input
              id="pupil-last"
              value={newLast}
              onChange={(e) => setNewLast(e.target.value)}
              placeholder="e.g. Okeke"
              className="mt-2 bg-parchment/60"
            />
          </div>
          <div>
            <Label className="text-xs text-slate-muted">Class *</Label>
            <Select value={newClassId} onValueChange={setNewClassId}>
              <SelectTrigger className="mt-2 bg-parchment/60">
                <SelectValue placeholder="Select class" />
              </SelectTrigger>
              <SelectContent>
                {(schoolClasses ?? []).map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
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
            <p className="font-display text-base text-ink-navy">
              {created.first_name} {created.last_name} added
            </p>
            <div className="mt-4">
              <p className="text-xs text-slate-muted">Student ID (login username & parent linking code)</p>
              <Mono className="text-base text-ink-navy">{created.admission_no}</Mono>
            </div>
            {credentials ? (
              <div className="mt-4 rounded-lg border border-brass/30 bg-parchment/60 p-4">
                <p className="text-xs font-medium text-ink-navy">Student login credentials</p>
                <p className="mt-2 text-xs text-slate-muted">
                  Username: <Mono className="text-ink-navy">{credentials.id}</Mono>
                </p>
                <p className="mt-1 text-xs text-slate-muted">
                  Password: <Mono className="text-ink-navy">{credentials.password}</Mono>
                </p>
                <p className="mt-3 text-xs text-slate-muted">
                  The student logs in at the sign-in page using this Student ID and password.
                  Copy these now — the password won't be shown again.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onClick={() => {
                    navigator.clipboard?.writeText(
                      `Student ID: ${credentials.id}\nPassword: ${credentials.password}`,
                    ).catch(() => {});
                    toast.success("Credentials copied");
                  }}
                >
                  <Copy className="size-3.5" /> Copy credentials
                </Button>
              </div>
            ) : creating ? (
              <p className="mt-3 text-xs text-slate-muted">Creating student login account…</p>
            ) : null}
            <p className="mt-4 text-xs text-slate-muted">
              Give the Student ID to the parent too — they enter it once to link their account to this pupil.
            </p>
          </div>
        ) : null}
      </Panel>

      <Panel
        title="Parent signup link"
        hint="Share this with parents so they can create their own account."
        className="mb-6"
      >
        <p className="text-sm text-slate-muted">
          Send this link to parents (via WhatsApp, SMS, or in person). They create their own
          account and link to their child using the Student ID you generated above.
        </p>
        <div className="mt-4 flex items-center gap-2">
          <div className="flex-1 truncate rounded-lg border border-hairline bg-parchment/40 px-3 py-2.5 text-sm text-ink-navy">
            {parentSignupLink || "/parent-signup"}
          </div>
          <Button
            variant="outline"
            size="icon"
            onClick={() => {
              navigator.clipboard?.writeText(parentSignupLink).catch(() => {});
              toast.success("Parent signup link copied");
            }}
            aria-label="Copy parent signup link"
          >
            <LinkIcon className="size-4" />
          </Button>
        </div>
      </Panel>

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
                {classOptions.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        }
      >
        {loading ? (
          <p className="py-6 text-sm text-slate-muted">Loading pupils…</p>
        ) : visible.length === 0 ? (
          <EmptyState
            title="No pupils yet"
            body="Add a pupil above. They'll appear here immediately and across every dashboard."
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
                </tr>
              </thead>
              <tbody>
                {visible.map((p) => (
                  <tr key={p.id} className="transition-colors hover:bg-parchment/60">
                    <td className="py-3 pr-4 text-ink-navy">
                      {p.first_name} {p.last_name}
                    </td>
                    <td className="py-3 pr-4">
                      <Mono className="text-ink-navy">{p.admission_no ?? "—"}</Mono>
                    </td>
                    <td className="py-3 pr-4 text-slate-muted">{p.class_name ?? "—"}</td>
                    <td className="py-3 pr-4 text-slate-muted">{p.house_name ?? "—"}</td>
                    <td className="py-3 pr-4 text-slate-muted">
                      {p.parent_id ? "Linked" : "Not linked"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Notice tone="gold" className="mt-6">
        Linking codes use each pupil's Student ID. Parents enter it on the Add Child screen.
      </Notice>
    </>
  );
}
