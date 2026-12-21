/**
 * The pages of a school's public website. Content comes from SchoolSiteData
 * (what the school typed in Settings -> Homepage, or friendly defaults).
 */
import {
  ArrowRight, BookOpen, ClipboardCheck, Clock, CreditCard, FileText, GraduationCap, Heart,
  Laptop, Mail, MapPin, Phone, PartyPopper, Target, Telescope, Users, ShieldCheck, UserPlus,
} from "lucide-react";

import type { SchoolSiteData } from "@/lib/school-homepage";
import {
  Accordion, AccordionContent, AccordionItem, AccordionTrigger,
} from "@/components/ui/accordion";
import { ApplicationForm } from "./sections";
import { SignInForm } from "./AuthDialog";
import { PageBanner, SiteLink } from "./SiteLayout";

type P = { data: SchoolSiteData; base: string };

const tint = (pct: number) => `color-mix(in srgb, var(--school-primary) ${pct}%, white)`;

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: "var(--school-primary)" }}>
      {children}
    </p>
  );
}

function PrimaryButton({ base, path, children }: { base: string; path: string; children: React.ReactNode }) {
  return (
    <SiteLink
      path={path}
      base={base}
      className="inline-flex items-center gap-2 rounded-full px-6 py-3.5 text-sm font-semibold text-white shadow-lg transition-transform hover:-translate-y-0.5"
      style={{ background: "var(--school-primary)" }}
    >
      {children}
    </SiteLink>
  );
}

/* ------------------------------ HOME ------------------------------ */

export function HomePage({ data, base }: P) {
  const cards = [
    { icon: Telescope, title: "Our vision", body: <p>{data.vision}</p>, bg: "var(--school-primary)" },
    { icon: Target, title: "Our mission", body: <p>{data.mission}</p>, bg: "color-mix(in srgb, var(--school-primary) 70%, black)" },
    {
      icon: Heart,
      title: "Core values",
      body: <ul className="space-y-1">{data.coreValues.map((v) => <li key={v}>{v}</li>)}</ul>,
      bg: "color-mix(in srgb, var(--school-primary) 45%, black)",
    },
    ...(data.curriculum.length
      ? [{
          icon: BookOpen,
          title: "Our curriculum",
          body: <ul className="space-y-1">{data.curriculum.map((v) => <li key={v}>{v}</li>)}</ul>,
          bg: "color-mix(in srgb, var(--school-primary) 80%, #0ea5e9)",
        }]
      : []),
  ];

  const platform = [
    { icon: FileText, title: "e-Notes", body: "Teachers share class notes your child can open any time." },
    { icon: ClipboardCheck, title: "Homework & tests", body: "Assignments and computer-based tests, marked and recorded automatically." },
    { icon: GraduationCap, title: "Report cards", body: "Termly results ready to view online as soon as they are approved." },
    { icon: CreditCard, title: "Online fees", body: "Pay school fees securely by card or transfer and get a receipt instantly." },
  ];

  return (
    <>
      {/* Hero */}
      <section className="relative isolate overflow-hidden text-white">
        {data.heroImageUrl ? <img src={data.heroImageUrl} alt="" className="absolute inset-0 -z-20 h-full w-full object-cover" /> : <div className="absolute inset-0 -z-20" style={{ background: "var(--school-primary)" }} />}
        <div
          className="absolute inset-0 -z-10"
          style={{ background: "linear-gradient(100deg, color-mix(in srgb, var(--school-primary) 55%, black) 8%, rgba(0,0,0,0.35) 70%)", opacity: data.heroImageUrl ? 0.92 : 1 }}
        />
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28 lg:py-36">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-semibold backdrop-blur">
            <span className="size-2 rounded-full bg-emerald-400" /> Admissions open
          </span>
          <h1 className="mt-5 max-w-3xl font-display text-4xl font-bold leading-[1.08] tracking-tight sm:text-6xl">
            {data.tagline}
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-white/90 sm:text-lg">{data.about}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <SiteLink path="/admission" base={base} className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3.5 text-sm font-semibold shadow-lg transition-transform hover:-translate-y-0.5" style={{ color: "var(--school-primary)" }}>
              Enrol today <ArrowRight className="size-4" />
            </SiteLink>
            <SiteLink path="/contact" base={base} className="inline-flex items-center gap-2 rounded-full border-2 border-white/80 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10">
              Get in touch
            </SiteLink>
          </div>
        </div>
      </section>

      {data.hasStats ? (
        <section className="border-b border-black/5 bg-white">
          <div className="mx-auto grid max-w-6xl grid-cols-3 divide-x divide-black/10 px-4 sm:px-6">
            {[
              [data.statYears, "Years of excellence"],
              [data.statStudents, "Pupils enrolled"],
              [data.statRatio, "Pupil : teacher ratio"],
            ].map(([v, l]) => (
              <div key={l} className="px-2 py-7 text-center sm:px-6">
                <p className="font-display text-2xl font-bold sm:text-4xl" style={{ color: "var(--school-primary)" }}>{v}</p>
                <p className="mt-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground sm:text-xs">{l}</p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Vision / mission / values */}
      <section className="bg-slate-50 py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <Eyebrow>Who we are</Eyebrow>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-4xl">What we stand for</h2>
          </div>
          <div className="mt-12 grid gap-x-6 gap-y-14 pt-6 sm:grid-cols-2 lg:grid-cols-4">
            {cards.map((c) => (
              <div key={c.title} className="relative rounded-2xl px-6 pb-8 pt-14 text-center text-white shadow-lg" style={{ background: c.bg }}>
                <span className="absolute -top-8 left-1/2 grid size-16 -translate-x-1/2 place-items-center rounded-full bg-white shadow-md ring-4 ring-slate-50" style={{ color: "var(--school-primary)" }}>
                  <c.icon className="size-7" />
                </span>
                <h3 className="font-display text-xl font-semibold">{c.title}</h3>
                <div className="mx-auto my-3 h-0.5 w-10 bg-white/70" />
                <div className="text-sm leading-relaxed text-white/90">{c.body}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Learning platform */}
      <section className="py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <Eyebrow>Learning platform</Eyebrow>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-4xl">School life, online</h2>
            <p className="mt-3 text-muted-foreground">Parents, pupils and teachers stay connected through our school portal.</p>
          </div>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {platform.map((f) => (
              <div key={f.title} className="rounded-2xl border border-black/10 bg-white p-6 shadow-sm">
                <span className="grid size-12 place-items-center rounded-full" style={{ background: tint(14), color: "var(--school-primary)" }}>
                  <f.icon className="size-5" />
                </span>
                <h3 className="mt-4 text-base font-semibold">{f.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{f.body}</p>
              </div>
            ))}
          </div>
          <div className="mt-8 text-center">
            <SiteLink path="/portal" base={base} className="inline-flex items-center gap-2 text-sm font-semibold" style={{ color: "var(--school-primary)" }}>
              Go to the school portal <ArrowRight className="size-4" />
            </SiteLink>
          </div>
        </div>
      </section>

      {/* Photos */}
      {data.campusPhotos.length ? (
        <section className="bg-slate-50 py-16 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <Eyebrow>Campus life</Eyebrow>
              <h2 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-4xl">A place to grow</h2>
            </div>
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {data.campusPhotos.slice(0, 6).map((src, i) => (
                <img key={src + i} src={src} alt={`${data.displayName} campus ${i + 1}`} loading="lazy" className="aspect-[4/3] w-full rounded-2xl object-cover shadow-md" />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* Call to action */}
      <section className="text-white" style={{ background: "linear-gradient(135deg, var(--school-primary), color-mix(in srgb, var(--school-primary) 55%, black))" }}>
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-5 px-4 py-14 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold sm:text-3xl">Give your child the best start at {data.displayName}</h2>
            <p className="mt-2 text-white/85">Applications take a few minutes. We will contact you to arrange a visit.</p>
          </div>
          <SiteLink path="/admission" base={base} className="inline-flex shrink-0 items-center gap-2 rounded-full bg-white px-7 py-3.5 text-sm font-semibold shadow-lg" style={{ color: "var(--school-primary)" }}>
            Apply now <ArrowRight className="size-4" />
          </SiteLink>
        </div>
      </section>
    </>
  );
}

/* ------------------------------ ABOUT ------------------------------ */

export function AboutPage({ data, base }: P) {
  return (
    <>
      <PageBanner title="About us" subtitle={data.tagline} />
      <section className="mx-auto max-w-4xl px-4 py-14 sm:px-6 sm:py-20">
        <p className="text-lg leading-relaxed text-foreground/85">{data.about}</p>
        {data.campusPhotos[0] ? (
          <img src={data.campusPhotos[0]} alt="" className="mt-8 aspect-[16/9] w-full rounded-2xl object-cover shadow-md" loading="lazy" />
        ) : null}
        <div className="mt-12 grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl p-6" style={{ background: tint(10) }}>
            <Telescope className="size-7" style={{ color: "var(--school-primary)" }} />
            <h2 className="mt-3 font-display text-xl font-semibold">Vision</h2>
            <p className="mt-2 text-sm leading-relaxed text-foreground/80">{data.vision}</p>
          </div>
          <div className="rounded-2xl p-6" style={{ background: tint(10) }}>
            <Target className="size-7" style={{ color: "var(--school-primary)" }} />
            <h2 className="mt-3 font-display text-xl font-semibold">Mission</h2>
            <p className="mt-2 text-sm leading-relaxed text-foreground/80">{data.mission}</p>
          </div>
        </div>
        <h2 className="mt-12 font-display text-2xl font-semibold">Core values</h2>
        <div className="mt-4 flex flex-wrap gap-2.5">
          {data.coreValues.map((v) => (
            <span key={v} className="rounded-full border px-4 py-2 text-sm font-medium" style={{ borderColor: "var(--school-primary)", color: "var(--school-primary)" }}>{v}</span>
          ))}
        </div>
        {data.curriculum.length ? (
          <>
            <h2 className="mt-12 font-display text-2xl font-semibold">Curriculum</h2>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {data.curriculum.map((v) => (
                <li key={v} className="flex items-center gap-2.5 rounded-xl border border-black/10 px-4 py-3 text-sm font-medium">
                  <BookOpen className="size-4" style={{ color: "var(--school-primary)" }} /> {v}
                </li>
              ))}
            </ul>
          </>
        ) : null}
        <div className="mt-12"><PrimaryButton base={base} path="/admission">Apply to {data.displayName} <ArrowRight className="size-4" /></PrimaryButton></div>
      </section>
    </>
  );
}

/* ----------------------------- ADMISSION ---------------------------- */

export function AdmissionPage({ data }: P) {
  const steps = [
    { icon: ClipboardCheck, title: "Apply online", body: "Fill in the short form below. No account is needed." },
    { icon: Users, title: "Meet & assess", body: "We invite you and your child to visit, meet the teachers and take a short assessment." },
    { icon: PartyPopper, title: "Offer & enrol", body: "Accept your offer, then pay fees securely from your parent account." },
  ];
  return (
    <>
      <PageBanner title="Admission" subtitle={`Join ${data.displayName}. Applying is simple and takes a few minutes.`} />
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="grid gap-5 md:grid-cols-3">
          {steps.map((s, i) => (
            <div key={s.title} className="flex gap-4 rounded-2xl border border-black/10 bg-white p-5 shadow-sm">
              <span className="grid size-11 shrink-0 place-items-center rounded-full text-white" style={{ background: "var(--school-primary)" }}>
                <s.icon className="size-5" />
              </span>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: "var(--school-primary)" }}>Step {i + 1}</p>
                <h3 className="text-base font-semibold">{s.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="mx-auto max-w-3xl" id="apply">
          <ApplicationForm data={data} />
          <p className="mt-6 text-center text-sm text-muted-foreground">
            Questions before you apply? Call {data.phone || "our admissions office"}
            {data.email ? <> or email <a className="font-medium underline" href={`mailto:${data.email}`}>{data.email}</a></> : null}.
          </p>
        </div>
      </section>
    </>
  );
}

/* ------------------------------ CONTACT ----------------------------- */

export function ContactPage({ data }: P) {
  const rows = [
    { icon: MapPin, label: "Address", value: data.address },
    ...(data.phone ? [{ icon: Phone, label: "Call us", value: data.phone, href: `tel:${data.phone.replace(/\s+/g, "")}` }] : []),
    ...(data.email ? [{ icon: Mail, label: "Email us", value: data.email, href: `mailto:${data.email}` }] : []),
    { icon: Clock, label: "Working hours", value: data.workingHours },
  ] as { icon: typeof MapPin; label: string; value: string; href?: string }[];
  const mapQ = encodeURIComponent(`${data.displayName} ${data.address}`);
  return (
    <>
      <PageBanner title="Contact us" subtitle="For enquiries, visits and any concern about your child's school life or payments." />
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="grid gap-4 sm:grid-cols-2">
          {rows.map((r) => (
            <div key={r.label} className="flex items-start gap-4 rounded-2xl border border-black/10 bg-white p-5 shadow-sm">
              <span className="grid size-11 shrink-0 place-items-center rounded-full" style={{ background: tint(14), color: "var(--school-primary)" }}>
                <r.icon className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{r.label}</p>
                {r.href ? <a href={r.href} className="mt-0.5 block break-words text-sm font-semibold hover:underline">{r.value}</a> : <p className="mt-0.5 text-sm font-semibold">{r.value}</p>}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-8 overflow-hidden rounded-2xl border border-black/10 shadow-sm">
          <iframe
            title={`Map of ${data.displayName}`}
            src={`https://www.google.com/maps?q=${mapQ}&output=embed`}
            className="h-80 w-full sm:h-96"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>
        <a
          href={`https://www.google.com/maps/search/?api=1&query=${mapQ}`}
          target="_blank"
          rel="noreferrer"
          className="mt-4 inline-flex items-center gap-2 text-sm font-semibold"
          style={{ color: "var(--school-primary)" }}
        >
          Open in Google Maps <ArrowRight className="size-4" />
        </a>
      </section>
    </>
  );
}

/* -------------------------------- FAQ ------------------------------- */

export function FaqPage({ data, base }: P) {
  const faqs = [
    { q: "How do I apply?", a: `Open the Admission page and fill in the short form. ${data.displayName} will contact you to arrange a visit and assessment.` },
    { q: "When can my child start?", a: "Pupils are admitted at the start of each term, and during the term where a class has space. The admissions team will confirm the date." },
    { q: "How do I pay school fees?", a: "Create a parent account, link your child, then pay online by card or bank transfer from the Portal. You get a receipt straight away." },
    { q: "I forgot my password. What do I do?", a: "Parents and staff can use “Forgot password” on the sign-in page. Pupils should tell their class teacher, who will approve a reset link sent to the pupil's email." },
    { q: "My child is not showing on my account.", a: "Ask your child's class teacher for a link code, then enter it on your parent dashboard to link your child." },
    { q: "Can we visit the school before applying?", a: "Yes. Call or message the school office to book a visit." },
  ];
  return (
    <>
      <PageBanner title="Frequently asked questions" subtitle="Quick answers for parents and pupils." />
      <section className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
        <Accordion type="single" collapsible className="space-y-3">
          {faqs.map((f, i) => (
            <AccordionItem key={f.q} value={`f${i}`} className="rounded-2xl border border-black/10 bg-white px-5 shadow-sm">
              <AccordionTrigger className="py-4 text-left text-[15px] font-semibold hover:no-underline">{f.q}</AccordionTrigger>
              <AccordionContent className="pb-4 text-sm leading-relaxed text-muted-foreground">{f.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
        <div className="mt-10 text-center">
          <p className="text-sm text-muted-foreground">Still have a question?</p>
          <div className="mt-3"><PrimaryButton base={base} path="/contact">Contact us <ArrowRight className="size-4" /></PrimaryButton></div>
        </div>
      </section>
    </>
  );
}

/* ------------------------------ PORTAL ------------------------------ */

export function PortalPage({ data }: P) {
  const groups = [
    { icon: Users, title: "Parents", body: "Pay fees, view attendance, homework and report cards for your children.", extra: <a href="/parent-signup" className="font-semibold underline underline-offset-2" style={{ color: "var(--school-primary)" }}>Create a parent account</a> },
    { icon: Laptop, title: "Pupils", body: "Sign in with your Student ID (it starts with SPL/) to see homework, notes and tests.", extra: <a href="/student-reset" className="font-semibold underline underline-offset-2" style={{ color: "var(--school-primary)" }}>Lost your password?</a> },
    { icon: ShieldCheck, title: "Teachers & staff", body: "Use the email your school invited. Class registers, exams and results are inside.", extra: null },
  ];
  return (
    <>
      <PageBanner title="School portal" subtitle={`Welcome to the ${data.displayName} portal. Sign in with your email or Student ID.`} />
      <section className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[1fr_1.1fr]">
        <div className="rounded-2xl border border-black/10 bg-white p-6 shadow-md sm:p-8">
          <h2 className="font-display text-2xl font-semibold">Sign in</h2>
          <p className="mb-5 mt-1 text-sm text-muted-foreground">You will go straight to your own dashboard.</p>
          <SignInForm />
          <p className="mt-5 flex items-center gap-2 text-sm text-muted-foreground">
            <UserPlus className="size-4" /> New parent?{" "}
            <a href="/parent-signup" className="font-semibold underline underline-offset-2" style={{ color: "var(--school-primary)" }}>Create an account</a>
          </p>
        </div>
        <div className="space-y-4">
          {groups.map((g) => (
            <div key={g.title} className="flex gap-4 rounded-2xl border border-black/10 bg-white p-5 shadow-sm">
              <span className="grid size-11 shrink-0 place-items-center rounded-full" style={{ background: tint(14), color: "var(--school-primary)" }}>
                <g.icon className="size-5" />
              </span>
              <div>
                <h3 className="text-base font-semibold">{g.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{g.body}</p>
                {g.extra ? <p className="mt-2 text-sm">{g.extra}</p> : null}
              </div>
            </div>
          ))}
          <div className="rounded-2xl p-5 text-sm leading-relaxed" style={{ background: tint(10) }}>
            <p className="font-semibold">Paying fees?</p>
            <p className="mt-1 text-foreground/80">Sign in, choose your child, open Fees and pay by card or bank transfer. Keep the page open until your payment is confirmed.</p>
          </div>
        </div>
      </section>
    </>
  );
}
