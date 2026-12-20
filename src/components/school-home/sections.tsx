/**
 * Aurelia template — middle content sections:
 * "Our Philosophy" feature grid, dark Academics section, Campus Life photo
 * grid and the Admissions section. Structure is fixed per school; only the
 * school name / photos passed via `data` vary.
 */
import { useState, useEffect } from "react";
import { Link } from "@tanstack/react-router";
import {
  Sparkles,
  HeartHandshake,
  Rocket,
  Users,
  ArrowRight,
  MessagesSquare,
  ClipboardCheck,
  PartyPopper,
  Trophy,
  Loader2,
  CheckCircle2,
} from "lucide-react";

import type { SchoolSiteData } from "@/lib/school-homepage";
import {
  getSchoolClassesPublicServer,
  submitAdmissionApplicationServer,
} from "@/lib/admissions.server";

export function PhilosophySection() {
  const features = [
    {
      icon: Sparkles,
      title: "Learner-first teaching",
      body: "Lessons are built around how each child learns best — paced to challenge, never to overwhelm.",
    },
    {
      icon: HeartHandshake,
      title: "Character & community",
      body: "Kindness, integrity and service are taught as deliberately as mathematics and language.",
    },
    {
      icon: Rocket,
      title: "Future-ready skills",
      body: "Technology, critical thinking and problem-solving are woven through every subject.",
    },
    {
      icon: Users,
      title: "Small classes, big attention",
      body: "Our teachers know every student by name, strength and next step.",
    },
  ];

  return (
    <section id="philosophy" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
      <div className="max-w-2xl">
        <p
          className="text-xs font-semibold uppercase tracking-[0.18em]"
          style={{ color: "var(--school-primary)" }}
        >
          Our Philosophy
        </p>
        <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          An education that goes beyond limits
        </h2>
        <p className="mt-4 text-base leading-relaxed text-muted-foreground">
          Four commitments shape everything that happens in our classrooms,
          on our fields and in our halls.
        </p>
      </div>

      <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {features.map((f) => (
          <div
            key={f.title}
            className="group rounded-2xl border border-border bg-card p-6 shadow-soft transition-transform hover:-translate-y-1"
          >
            <span
              className="grid size-11 place-items-center rounded-xl"
              style={{ background: "color-mix(in srgb, var(--school-primary) 12%, white)", color: "var(--school-primary)" }}
            >
              <f.icon className="size-5" />
            </span>
            <h3 className="mt-4 text-base font-semibold text-foreground">{f.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export function AcademicsSection() {
  const stages = [
    {
      name: "Early Years",
      body: "Play-based foundations in numeracy, literacy and social skills that make school feel like home.",
    },
    {
      name: "Primary",
      body: "A rigorous core curriculum enriched with languages, arts, coding and physical education.",
    },
    {
      name: "Secondary",
      body: "Exam-focused depth, leadership opportunities and personalised guidance for what comes next.",
    },
  ];

  return (
    <section id="academics" className="bg-foreground text-background">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
        <div className="max-w-2xl">
          <p
            className="text-xs font-semibold uppercase tracking-[0.18em]"
            style={{ color: "var(--school-primary)" }}
          >
            Academics
          </p>
          <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            A curriculum built for depth, not cramming
          </h2>
          <p className="mt-4 text-base leading-relaxed text-background/70">
            Every stage is designed to meet children where they are — and take
            them further than they thought they could go.
          </p>
        </div>

        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {stages.map((s, i) => (
            <div
              key={s.name}
              className="rounded-2xl border border-background/15 bg-background/5 p-6"
            >
              <span
                className="font-display text-4xl font-semibold opacity-60"
                style={{ color: "var(--school-primary)" }}
              >
                0{i + 1}
              </span>
              <h3 className="mt-3 text-lg font-semibold">{s.name}</h3>
              <p className="mt-2 text-sm leading-relaxed text-background/70">{s.body}</p>
            </div>
          ))}
        </div>

        <a
          href="#admissions"
          className="mt-10 inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-foreground transition-transform hover:-translate-y-0.5"
          style={{ background: "var(--school-primary)" }}
        >
          Start your journey
          <ArrowRight className="size-4" />
        </a>
      </div>
    </section>
  );
}

export function CampusLifeSection({ data }: { data: SchoolSiteData }) {
  const photos = data.campusPhotos;

  return (
    <section id="campus-life" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
      <div className="max-w-2xl">
        <p
          className="text-xs font-semibold uppercase tracking-[0.18em]"
          style={{ color: "var(--school-primary)" }}
        >
          Campus Life
        </p>
        <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          Life at {data.displayName}
        </h2>
        <p className="mt-4 text-base leading-relaxed text-muted-foreground">
          Clubs, competitions, service projects and celebrations — the parts of
          school students remember forever.
        </p>
      </div>

      <div className="mt-10 grid auto-rows-[190px] grid-cols-2 gap-4 sm:auto-rows-[220px] lg:grid-cols-3">
        {photos.slice(0, 5).map((url, i) => (
          <div
            key={url}
            className={
              i === 0
                ? "row-span-2 overflow-hidden rounded-2xl border border-border shadow-soft"
                : "overflow-hidden rounded-2xl border border-border shadow-soft"
            }
          >
            <img
              src={url}
              alt={`${data.displayName} campus life ${i + 1}`}
              className="size-full h-full w-full object-cover transition-transform duration-300 hover:scale-105"
              loading="lazy"
            />
          </div>
        ))}

        {photos.length < 3 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border px-4 text-center">
            <PartyPopper className="size-6" style={{ color: "var(--school-primary)" }} />
            <p className="text-sm font-medium text-foreground">Events & celebrations</p>
            <p className="text-xs text-muted-foreground">Clubs, sports and community days</p>
          </div>
        ) : null}
      </div>

      <div className="mt-8 flex flex-wrap gap-2">
        {[Trophy, PartyPopper, MessagesSquare].map((Icon, i) => (
          <span
            key={i}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-foreground"
          >
            <Icon className="size-3.5" style={{ color: "var(--school-primary)" }} />
            {["Sports & inter-house competitions", "Arts, drama & music", "Clubs & societies"][i]}
          </span>
        ))}
      </div>
    </section>
  );
}

export function ApplicationForm({ data }: { data: SchoolSiteData }) {
  const [classes, setClasses] = useState<{ id: string; name: string }[]>([]);
  const [classesLoading, setClassesLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [childFirst, setChildFirst] = useState("");
  const [childLast, setChildLast] = useState("");
  const [dob, setDob] = useState("");
  const [parentName, setParentName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [classId, setClassId] = useState("");
  const [message, setMessage] = useState("");

  // Fetch the school's real class list once.
  useEffect(() => {
    let active = true;
    (async () => {
      const r = await getSchoolClassesPublicServer({ data: { schoolId: data.schoolId } });
      if (!active) return;
      if (r.ok) setClasses(r.classes);
      setClassesLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [data.schoolId]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const r = await submitAdmissionApplicationServer({
      data: {
        schoolId: data.schoolId,
        childFirstName: childFirst,
        childLastName: childLast,
        dateOfBirth: dob,
        parentName,
        parentPhone: phone,
        parentEmail: email,
        classId,
        message,
      },
    });
    setSubmitting(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setDone(true);
  }

  if (done) {
    return (
      <div className="mt-10 rounded-2xl border border-border bg-card p-8 text-center shadow-soft">
        <span
          className="mx-auto grid size-12 place-items-center rounded-full text-white"
          style={{ background: "var(--school-primary)" }}
        >
          <CheckCircle2 className="size-6" />
        </span>
        <h3 className="mt-4 font-display text-xl font-semibold text-foreground">
          Application received
        </h3>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
          Thank you, {parentName.split(" ")[0] || "parent"}. We've received
          {" "}{childFirst}'s application for {data.displayName}. Our admissions
          team will be in touch shortly.
        </p>
        <button
          type="button"
          onClick={() => {
            setDone(false);
            setChildFirst(""); setChildLast(""); setDob(""); setParentName("");
            setPhone(""); setEmail(""); setClassId(""); setMessage("");
          }}
          className="mt-6 rounded-full border border-border bg-card px-5 py-2 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
        >
          Submit another application
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={submit}
      className="mt-10 rounded-2xl border border-border bg-card p-6 shadow-soft sm:p-8"
    >
      <h3 className="font-display text-xl font-semibold text-foreground">
        Apply to {data.displayName}
      </h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Tell us about your child — we'll get back to you to arrange a visit.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground" htmlFor="app-child-first">
            Child's first name <span className="text-destructive">*</span>
          </label>
          <input
            id="app-child-first"
            value={childFirst}
            onChange={(e) => setChildFirst(e.target.value)}
            required
            className="w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
            placeholder="e.g. Chinaza"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground" htmlFor="app-child-last">
            Child's last name
          </label>
          <input
            id="app-child-last"
            value={childLast}
            onChange={(e) => setChildLast(e.target.value)}
            className="w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
            placeholder="e.g. Okeke"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground" htmlFor="app-dob">
            Date of birth
          </label>
          <input
            id="app-dob"
            type="date"
            value={dob}
            onChange={(e) => setDob(e.target.value)}
            className="w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground" htmlFor="app-class">
            Class applying for <span className="text-destructive">*</span>
          </label>
          <select
            id="app-class"
            value={classId}
            onChange={(e) => setClassId(e.target.value)}
            required
            disabled={classesLoading}
            className="w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none disabled:opacity-60"
          >
            <option value="">{classesLoading ? "Loading classes…" : "Select a class"}</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <label className="text-sm font-medium text-foreground" htmlFor="app-parent">
            Parent / guardian name <span className="text-destructive">*</span>
          </label>
          <input
            id="app-parent"
            value={parentName}
            onChange={(e) => setParentName(e.target.value)}
            required
            className="w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
            placeholder="e.g. Mrs. Adaeze Okeke"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground" htmlFor="app-phone">
            Phone <span className="text-destructive">*</span>
          </label>
          <input
            id="app-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
            className="w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
            placeholder="e.g. 0803 123 4567"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground" htmlFor="app-email">
            Email (optional)
          </label>
          <input
            id="app-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
            placeholder="you@email.com"
          />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <label className="text-sm font-medium text-foreground" htmlFor="app-message">
            Message (optional)
          </label>
          <textarea
            id="app-message"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={3}
            className="w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
            placeholder="Anything you'd like us to know about your child?"
          />
        </div>
      </div>

      {error ? (
        <p className="mt-4 text-sm text-destructive">{error}</p>
      ) : null}

      <button
        type="submit"
        disabled={submitting || classesLoading}
        className="mt-6 inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-white shadow-soft transition-transform hover:-translate-y-0.5 disabled:opacity-60"
        style={{ background: "var(--school-primary)" }}
      >
        {submitting ? (
          <><Loader2 className="size-4 animate-spin" /> Submitting…</>
        ) : (
          <>Submit application <ArrowRight className="size-4" /></>
        )}
      </button>
    </form>
  );
}

export function AdmissionsSection({ data }: { data: SchoolSiteData }) {
  const steps = [
    {
      icon: ClipboardCheck,
      title: "Submit an application",
      body: "Fill in the form below — it takes a few minutes and there's no account to create first.",
    },
    {
      icon: Users,
      title: "Assessment & interview",
      body: "We meet your child, review their records and make sure we're the right fit together.",
    },
    {
      icon: PartyPopper,
      title: "Offer & enrolment",
      body: "Receive your offer, accept it, and pay fees securely from your parent dashboard.",
    },
  ];

  return (
    <section id="admissions" className="border-y border-border/60 bg-card/50">
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:py-24">
        <div className="max-w-2xl">
          <p
            className="text-xs font-semibold uppercase tracking-[0.18em]"
            style={{ color: "var(--school-primary)" }}
          >
            Admissions
          </p>
          <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Three steps to join {data.displayName}
          </h2>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground">
            A simple, transparent process — and a team that answers the phone.
          </p>
        </div>

        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {steps.map((s, i) => (
            <div key={s.title} className="relative rounded-2xl border border-border bg-card p-6 shadow-soft">
              <span
                className="absolute -top-3 left-6 rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white"
                style={{ background: "var(--school-primary)" }}
              >
                Step {i + 1}
              </span>
              <span
                className="grid size-11 place-items-center rounded-xl"
                style={{ background: "color-mix(in srgb, var(--school-primary) 12%, white)", color: "var(--school-primary)" }}
              >
                <s.icon className="size-5" />
              </span>
              <h3 className="mt-4 text-base font-semibold text-foreground">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
            </div>
          ))}
        </div>

        <ApplicationForm data={data} />

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <a
            href="#contact"
            className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-6 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-secondary"
          >
            Talk to admissions
          </a>
        </div>
      </div>
    </section>
  );
}
