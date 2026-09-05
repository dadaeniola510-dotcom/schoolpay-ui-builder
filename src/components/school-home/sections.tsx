/**
 * Aurelia template — middle content sections:
 * "Our Philosophy" feature grid, dark Academics section, Campus Life photo
 * grid and the Admissions section. Structure is fixed per school; only the
 * school name / photos passed via `data` vary.
 */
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
} from "lucide-react";

import type { SchoolSiteData } from "@/lib/school-homepage";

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

export function AdmissionsSection({ data }: { data: SchoolSiteData }) {
  const steps = [
    {
      icon: ClipboardCheck,
      title: "Submit an application",
      body: "Create a parent account and submit your child's application online in minutes.",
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
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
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

        <div className="mt-10 flex flex-wrap items-center gap-3">
          <Link
            to="/parent-signup"
            className="inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-white shadow-soft transition-transform hover:-translate-y-0.5"
            style={{ background: "var(--school-primary)" }}
          >
            Apply to {data.displayName}
            <ArrowRight className="size-4" />
          </Link>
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
