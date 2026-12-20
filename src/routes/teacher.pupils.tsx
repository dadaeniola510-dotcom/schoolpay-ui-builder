import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Link as LinkIcon } from "lucide-react";

import { EmptyState, Mono, Notice, PageHeader, Panel } from "@/components/teacher/Shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth-context";
import { useAsync, useClasses, useCampuses, useTeacherFlags, useMySchool } from "@/lib/supabase-data";
import { getSupabase } from "@/lib/supabase";
import {
  createStudentAccountServer,
  decideResetRequestServer,
  listResetRequestsServer,
  setPupilEmailServer,
  type ResetRequestRow,
} from "@/lib/student.server";
import { generateAdmissionNumber } from "@/lib/campus-utils";
import { canonicalUrl } from "@/lib/url";

export const Route = createFileRoute("/teacher/pupils")({
  head: () => ({
    meta: [
      { title: "Pupils — SchoolPay Lite" },
      {
        name: "description",
        content: "Pupil records for your class, with student IDs and parent linking codes.",
      },
      { property: "og:title", content: "Pupils — SchoolPay Lite" },
      {
        property: "og:description",
        content: "Pupil records for your class, with student IDs and parent linking codes.",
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
  student_user_id: string | null;
};

function PupilsPage() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;

  const { data: schoolClasses } = useClasses(schoolId);
  const { data: school } = useMySchool();
  const { data: campuses } = useCampuses(schoolId);
  const flags = useTeacherFlags(schoolId, session?.userId ?? null);
  const pupilCap = school?.pupil_cap ?? null;
  const isUnlimited = pupilCap === null;
  const assignedClassId = flags.assignedClassId;
  const assignedClass = (schoolClasses ?? []).find((c) => c.id === assignedClassId) ?? null;

  const { data: pupils, loading, reload } = useAsync<PupilView[]>(async () => {
    const sb = getSupabase();
    if (!sb || !schoolId || !assignedClassId) return [];
    const { data, error } = await sb
      .from("pupils")
      .select("id, admission_no, first_name, last_name, parent_id, student_user_id, classes(name), houses(name)")
      .eq("school_id", schoolId)
      .eq("class_id", assignedClassId)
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
      student_user_id: row.student_user_id,
    }));
  }, [schoolId, assignedClassId]);

  const [query, setQuery] = useState("");
  const [newFirst, setNewFirst] = useState("");
  const [newLast, setNewLast] = useState("");
  const [created, setCreated] = useState<PupilView | null>(null);
  const [newEmail, setNewEmail] = useState("");
  const [accountNote, setAccountNote] = useState<{ email: string; emailSent: boolean } | null>(null);
  const [creating, setCreating] = useState(false);
  const [planLimitBlocked, setPlanLimitBlocked] = useState(false);
  const [requests, setRequests] = useState<ResetRequestRow[]>([]);
  const [deciding, setDeciding] = useState<string | null>(null);

  async function loadRequests() {
    const r = await listResetRequestsServer();
    if (r.ok) setRequests(r.requests);
  }
  useEffect(() => {
    void loadRequests();
  }, [schoolId, assignedClassId]);

  const parentSignupLink = canonicalUrl("/parent-signup");

  const visible = useMemo(
    () =>
      (pupils ?? []).filter((p) =>
        `${p.first_name ?? ""} ${p.last_name ?? ""}`
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
      ),
    [pupils, query],
  );

  async function decide(id: string, approve: boolean) {
    setDeciding(id);
    const r = await decideResetRequestServer({ data: { requestId: id, approve } });
    setDeciding(null);
    if (!r.ok) return toast.error(r.error);
    toast.success(approve ? "Reset link sent to the pupil's email" : "Request declined");
    void loadRequests();
  }

  async function createLogin(pupil: PupilView) {
    const email = window.prompt(`Email address for ${pupil.first_name ?? "this pupil"} (Gmail is fine):`);
    if (!email || !schoolId) return;
    const r = await createStudentAccountServer({
      data: {
        pupilId: pupil.id,
        admissionNo: pupil.admission_no ?? "",
        firstName: pupil.first_name ?? "",
        lastName: pupil.last_name ?? "",
        schoolId,
        studentEmail: email,
      },
    });
    if (!r.ok) return toast.error(r.error);
    toast.success(r.emailSent ? `Password link sent to ${r.email}` : "Login created, but the email could not be sent");
    reload();
  }

  async function addPupil() {
    if (!newFirst.trim()) {
      toast.error("Enter the pupil's first name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail.trim())) {
      toast.error("Enter the pupil's email address. Ask them to create a Gmail if they do not have one.");
      return;
    }
    if (!assignedClassId) {
      toast.error("No class assigned. Ask your principal to assign you a class.");
      return;
    }
    const sb = getSupabase();
    if (!sb || !schoolId) {
      toast.error("Database not configured.");
      return;
    }
    setAccountNote(null);
    setCreated(null);

    // Plan limit check — block if school has reached its pupil cap
    if (!isUnlimited && pupilCap !== null) {
      const { count } = await sb
        .from("pupils")
        .select("id", { count: "exact", head: true })
        .eq("school_id", schoolId)
        .eq("active", true);
      if ((count ?? 0) >= pupilCap) {
        setPlanLimitBlocked(true);
        toast.error("Pupil limit reached", {
          description: `Your school's plan allows ${pupilCap} pupils. Upgrade to add more.`,
        });
        return;
      }
    }
    setPlanLimitBlocked(false);

    const campusCount = campuses?.length ?? 1;
    const classCampusId = assignedClass?.campus_id ?? null;
    const classCampus = (campuses ?? []).find((c) => c.id === classCampusId) ?? null;
    const campusCode = classCampus?.campus_code ?? null;
    const admissionNo = generateAdmissionNumber(campusCount, campusCode);
    const { data, error } = await sb
      .from("pupils")
      .insert({
        school_id: schoolId,
        first_name: newFirst.trim(),
        last_name: newLast.trim(),
        admission_no: admissionNo,
        class_id: assignedClassId,
        campus_id: classCampusId,
        student_email: newEmail.trim().toLowerCase(),
        active: true,
      })
      .select("id, admission_no, first_name, last_name, parent_id")
      .single();
    if (error) {
      toast.error(error.message);
      return;
    }
    const pupil: PupilView = {
      id: data.id,
      admission_no: data.admission_no,
      first_name: data.first_name,
      last_name: data.last_name,
      class_name: assignedClass?.name ?? null,
      house_name: null,
      student_user_id: null,
      parent_id: data.parent_id,
    };
    setCreated(pupil);
    setNewFirst("");
    setNewLast("");
    setNewEmail("");
    toast.success("Pupil added", { description: `${pupil.first_name} · ${pupil.admission_no}` });

    setCreating(true);
    const acct = await createStudentAccountServer({
      data: {
        pupilId: data.id,
        admissionNo: admissionNo,
        firstName: data.first_name ?? "",
        lastName: data.last_name ?? "",
        schoolId,
        studentEmail: newEmail,
      },
    });
    setCreating(false);

    if (acct.ok) {
      setAccountNote({ email: acct.email, emailSent: acct.emailSent });
      toast.success("Pupil account created", {
        description: acct.emailSent ? `Password link sent to ${acct.email}` : "Account ready, but the email could not be sent.",
      });
    } else {
      toast.error("Pupil account creation failed", { description: acct.error });
    }

    reload();
  }

  // No class assigned — show locked state
  if (!assignedClassId) {
    return (
      <>
        <PageHeader
          title="Pupils"
          description="Pupil management is locked until your principal assigns you a class."
        />
        <Panel title="Pupils">
          <EmptyState
            title="No class assigned"
            body="Your principal needs to assign you a class before you can add or manage pupils. Once assigned, you'll see pupils in that class only."
          />
        </Panel>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Pupils"
        description={`Pupils in ${assignedClass?.name ?? "your class"}. New pupils are automatically enrolled in this class.`}
      />

      <Panel
        title="Add a pupil"
        hint={`Class: ${assignedClass?.name ?? "—"}`}
        className="mb-6"
      >
        {planLimitBlocked && !isUnlimited && (
          <div className="mb-4 rounded-xl border border-destructive/30 bg-destructive/5 p-4">
            <p className="text-sm font-medium text-destructive">
              Pupil limit reached ({pupilCap} pupils)
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Your school's current plan allows up to {pupilCap} pupils. To add more, the plan needs to be upgraded.
            </p>
            <a href="/principal/subscription-payment">
              <Button variant="outline" size="sm" className="mt-3">
                Upgrade your plan
              </Button>
            </a>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.3fr_auto] lg:items-end">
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
            <Label htmlFor="pupil-email" className="text-xs text-slate-muted">
              Pupil's email (Gmail)
            </Label>
            <Input
              id="pupil-email"
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="e.g. chinaza@gmail.com"
              className="mt-2 bg-parchment/60"
            />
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
            {accountNote ? (
              <div className="mt-4 rounded-lg border border-brass/30 bg-parchment/60 p-4">
                <p className="text-xs font-medium text-ink-navy">
                  {accountNote.emailSent ? "Password link sent" : "Account created"}
                </p>
                <p className="mt-2 text-xs text-slate-muted">
                  {accountNote.emailSent
                    ? `The pupil chooses their own password from the email sent to ${accountNote.email}. They sign in with the Student ID above.`
                    : `We could not email ${accountNote.email}. Check the address, then use "Forgot password" on the sign-in page so the pupil can ask for a new link.`}
                </p>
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

      {requests.length > 0 ? (
        <Panel title="Password reset requests" hint="Pupils who say they lost their password. Approve only after you have checked with them." className="mb-6">
          <ul className="divide-y divide-hairline">
            {requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-medium text-ink-navy">{r.name}</p>
                  <p className="text-xs text-slate-muted">
                    <Mono>{r.admissionNo}</Mono> · asked {new Date(r.createdAt).toLocaleDateString("en-NG")}
                    {!r.hasEmail ? " · no email on file" : ""}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" disabled={deciding === r.id} onClick={() => void decide(r.id, true)}>
                    Approve and email link
                  </Button>
                  <Button size="sm" variant="outline" disabled={deciding === r.id} onClick={() => void decide(r.id, false)}>
                    Decline
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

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
        hint={`${visible.length} in ${assignedClass?.name ?? "your class"}`}
        className="mt-6"
        action={
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name"
            className="h-9 w-40 bg-parchment/60"
          />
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
                  <th className="pb-3 pr-4 font-medium">Actions</th>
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
                    <td className="py-3 pr-4">
                      {p.student_user_id ? (
                        <span className="text-xs text-slate-muted">Account active</span>
                      ) : (
                        <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => void createLogin(p)}>
                          Create login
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

      <Notice tone="gold" className="mt-6">
        Linking codes use each pupil's Student ID. Parents enter it on the Add Child screen.
      </Notice>
    </>
  );
}
