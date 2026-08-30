import { Link } from "@tanstack/react-router";

import { Reveal } from "@/components/motion/Reveal";
import { TiltCard } from "@/components/motion/TiltCard";

type Tier = {
  name: string;
  pupils: string;
  regular?: string;
  price: string;
  cadence?: string;
  note: string;
  points: string[];
  from?: boolean;
  highlight?: boolean;
};

const TIERS: Tier[] = [
  {
    name: "Free",
    pupils: "Up to 50 pupils",
    price: "₦0",
    cadence: "free forever",
    note: "Core features only. Limited to our first 10 schools.",
    points: ["Fee collection", "Payment reminders", "Student portal"],
  },
  {
    name: "Starter",
    pupils: "51 – 150 pupils",
    regular: "₦12,000",
    price: "₦6,000",
    cadence: "/month",
    note: "14-day free trial.",
    points: ["Everything in Free", "Attendance", "Report cards"],
  },
  {
    name: "Small",
    pupils: "151 – 400 pupils",
    regular: "₦25,000",
    price: "₦12,500",
    cadence: "/month",
    note: "14-day free trial.",
    points: ["Everything in Starter", "Principal's dashboard", "Payment Plans"],
    highlight: true,
  },
  {
    name: "Medium",
    pupils: "Up to 1,000 pupils",
    regular: "₦45,000",
    price: "₦22,500",
    cadence: "/month",
    note: "14-day free trial.",
    points: ["Everything in Small", "Multi-class reporting", "Priority support"],
  },
  {
    name: "Large",
    pupils: "Over 1,000 pupils",
    from: true,
    regular: "₦70,000",
    price: "₦35,000",
    cadence: "/month",
    note: "Custom pricing. 14-day free trial.",
    points: ["Everything in Medium", "Tailored onboarding", "Dedicated account contact"],
  },
];

export function Pricing() {
  return (
    <section id="pricing" className="border-t border-border/70 bg-card">
      <div className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
        <Reveal>
          <h2 className="max-w-2xl font-display text-3xl leading-tight font-semibold tracking-tight text-balance text-foreground sm:text-4xl">
            Transparent pricing, set by pupil numbers.
          </h2>
        </Reveal>

        <Reveal delay={80}>
          <p className="mt-6 max-w-3xl rounded-2xl border border-brass/40 bg-brass-soft/40 px-5 py-4 text-sm leading-relaxed text-foreground">
            Founding School Program — 50% off your first 3 months + your price locked in for
            life. Limited to our first 15 schools.
          </p>
        </Reveal>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {TIERS.map((t, i) => (
            <Reveal key={t.name} delay={(i % 3) * 70}>
              <TiltCard className="h-full">
                <article
                  className={`flex h-full flex-col rounded-2xl border p-6 shadow-soft sm:p-7 ${
                    t.highlight
                      ? "border-brass/50 bg-background ring-1 ring-brass/25"
                      : "border-border bg-background"
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="font-display text-lg font-semibold text-foreground">{t.name}</h3>
                    {t.highlight && (
                      <span className="rounded-full bg-brass-soft px-2.5 py-1 text-[0.7rem] font-medium tracking-wide text-accent-foreground uppercase">
                        Popular
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{t.pupils}</p>

                  <div className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    {t.from && <span className="text-sm text-muted-foreground">from</span>}
                    {t.regular && (
                      <span className="numeric text-sm text-muted-foreground line-through">{t.regular}</span>
                    )}
                    <span className="numeric text-3xl font-semibold text-foreground">{t.price}</span>
                    {t.cadence && <span className="text-sm text-muted-foreground">{t.cadence}</span>}
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{t.note}</p>

                  <ul className="mt-6 space-y-3 text-sm text-muted-foreground">
                    {t.points.map((p) => (
                      <li key={p} className="flex gap-3">
                        <span className="mt-2 h-px w-4 shrink-0 bg-brass/70" aria-hidden="true" />
                        <span>{p}</span>
                      </li>
                    ))}
                  </ul>

                  <Link
                    to="/register-school"
                    className={`mt-8 inline-flex items-center justify-center rounded-xl px-5 py-2.5 text-sm font-medium transition-colors ${
                      t.highlight
                        ? "bg-primary text-primary-foreground hover:opacity-90"
                        : "border border-border bg-card text-foreground hover:bg-secondary"
                    }`}
                  >
                    Register your school
                  </Link>
                </article>
              </TiltCard>
            </Reveal>
          ))}
        </div>

        <Reveal delay={120}>
          <p className="mt-8 text-sm text-muted-foreground">
            All prices in naira, billed monthly, cancel any time. Paid tiers include a 14-day
            free trial; struck-through figures are the regular price outside the Founding
            School Program.
          </p>
        </Reveal>
      </div>
    </section>
  );
}

export default Pricing;
