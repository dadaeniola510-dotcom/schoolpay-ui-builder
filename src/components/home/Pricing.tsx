import { Link } from "@tanstack/react-router";

import { Reveal } from "@/components/motion/Reveal";
import { INCLUDED_SUPPORT_MONTHS } from "@/lib/pricing";

const INCLUDED = [
  "Fee collection, reminders and payment plans",
  "Attendance, report cards and CBT exams",
  "Parent, teacher, finance and student portals",
  "AI Study Assistant and AI result analysis",
  "Your own school website and branding",
  `${INCLUDED_SUPPORT_MONTHS} months of hosting, updates and support`,
];

const STEPS = [
  { n: "01", title: "Register your school", body: "Free for 14 days. No credit card needed." },
  { n: "02", title: "Enter your details", body: "Your pupil count, campuses and how you collect fees." },
  { n: "03", title: "Get your custom price", body: "A naira price made for your school, shown before you pay anything." },
];

export function Pricing() {
  return (
    <section id="pricing" className="border-t border-border/70 bg-card">
      <div className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
        <Reveal>
          <h2 className="max-w-2xl font-display text-3xl leading-tight font-semibold tracking-tight text-balance text-foreground sm:text-4xl">
            A price made for your school.
          </h2>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">
            A school with 80 pupils and a school with 1,200 should not pay the same. So there is no
            one-size price list. Enter your school&apos;s details and we work out a custom price for
            you, in naira. It is a one-time licence, not a monthly subscription.
          </p>
        </Reveal>

        <div className="mt-12 grid gap-5 lg:grid-cols-5">
          <Reveal className="lg:col-span-3">
            <article className="flex h-full flex-col rounded-2xl border border-brass/50 bg-background p-6 ring-1 ring-brass/25 shadow-lift sm:p-8">
              <h3 className="font-display text-lg font-semibold text-foreground">
                Every school gets everything
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">
                No locked features. Your price depends on your size, not on what you can use.
              </p>
              <ul className="mt-6 space-y-3 text-sm text-muted-foreground">
                {INCLUDED.map((p) => (
                  <li key={p} className="flex gap-3">
                    <span className="mt-2 h-px w-4 shrink-0 bg-brass/70" aria-hidden="true" />
                    <span>{p}</span>
                  </li>
                ))}
              </ul>
              <Link
                to="/register-school"
                className="mt-8 inline-flex items-center justify-center rounded-xl bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:opacity-90"
              >
                Get my custom price
              </Link>
            </article>
          </Reveal>

          <Reveal delay={80} className="lg:col-span-2">
            <article className="flex h-full flex-col rounded-2xl border border-border bg-background p-6 shadow-card sm:p-7">
              <h3 className="font-display text-lg font-semibold text-foreground">How it works</h3>
              <ol className="mt-5 space-y-5">
                {STEPS.map((s) => (
                  <li key={s.n} className="flex gap-4">
                    <span className="numeric text-xs text-brass">{s.n}</span>
                    <div>
                      <p className="text-sm font-medium text-foreground">{s.title}</p>
                      <p className="mt-0.5 text-sm text-muted-foreground">{s.body}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <p className="mt-auto pt-5 text-xs leading-relaxed text-muted-foreground">
                Running several schools or campuses?{" "}
                <Link to="/contact" className="underline">
                  Talk to us
                </Link>{" "}
                for a group price.
              </p>
            </article>
          </Reveal>
        </div>

        <Reveal delay={120}>
          <p className="mt-8 text-sm text-muted-foreground">
            All prices are in naira. From year 2 a small annual management fee, based on your
            school&apos;s size, keeps hosting, backups, support and updates running. If you skip it,
            your school keeps its data and core features.
          </p>
        </Reveal>
      </div>
    </section>
  );
}

export default Pricing;
