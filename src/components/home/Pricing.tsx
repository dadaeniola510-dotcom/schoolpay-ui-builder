import { Link } from "@tanstack/react-router";

import { Reveal } from "@/components/motion/Reveal";
import {
  FOUNDING_DISCOUNT_PERCENT,
  FOUNDING_SCHOOL_LIMIT,
  PRICING_TIERS,
  formatNaira,
} from "@/lib/pricing";

export function Pricing() {
  return (
    <section id="pricing" className="border-t border-border/70 bg-card">
      <div className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
        <Reveal>
          <h2 className="max-w-2xl font-display text-3xl leading-tight font-semibold tracking-tight text-balance text-foreground sm:text-4xl">
            Pay once. The first year is on us.
          </h2>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">
            One-time licence, priced by pupil numbers, in naira. Hosting, updates and support
            for the first year are included. Every paid plan starts with a 14-day free trial —
            no credit card required.
          </p>
        </Reveal>

        <Reveal delay={80}>
          <div className="mt-6 max-w-3xl rounded-2xl border border-brass/40 bg-brass-soft/40 px-5 py-4 text-sm leading-relaxed text-foreground">
            <strong>Founding School Program</strong> — {FOUNDING_DISCOUNT_PERCENT}% off your
            licence and your management fee locked in for life. Limited to our first{" "}
            {FOUNDING_SCHOOL_LIMIT} schools.
          </div>
        </Reveal>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {PRICING_TIERS.map((t, i) => {
            const isFree = t.price === 0;
            const isHighlight = t.name === "Small";
            return (
              <Reveal key={t.name} delay={(i % 3) * 70}>
                <article
                  className={`flex h-full flex-col rounded-2xl border p-6 shadow-card sm:p-7 ${
                    isHighlight
                      ? "border-brass/50 bg-background ring-1 ring-brass/25 shadow-lift"
                      : "border-border bg-background"
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="font-display text-lg font-semibold text-foreground">{t.name}</h3>
                    {isHighlight && (
                      <span className="rounded-full bg-brass-soft px-2.5 py-1 text-[0.7rem] font-medium tracking-wide text-foreground uppercase">
                        Popular
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{t.pupils}</p>

                  <div className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    {!isFree && (
                      <span className="numeric text-sm text-muted-foreground line-through">
                        {formatNaira(t.price)}
                      </span>
                    )}
                    <span className="numeric text-3xl font-semibold text-foreground">
                      {isFree ? "₦0" : formatNaira(t.foundingPrice)}
                    </span>
                    {!isFree && (
                      <span className="text-sm text-muted-foreground">
                        {t.name === "Large" ? "and up, one-time" : "one-time"}
                      </span>
                    )}
                    {isFree && <span className="text-sm text-muted-foreground">free forever</span>}
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                    {isFree
                      ? "Core features. Limited to our first 10 schools."
                      : "Year 1 hosting, updates & support included. From year 2: " +
                        formatNaira(t.managementFee) +
                        "/year management fee."}
                  </p>

                  <ul className="mt-6 space-y-3 text-sm text-muted-foreground">
                    {t.highlights.map((p) => (
                      <li key={p} className="flex gap-3">
                        <span className="mt-2 h-px w-4 shrink-0 bg-brass/70" aria-hidden="true" />
                        <span>{p}</span>
                      </li>
                    ))}
                  </ul>

                  <Link
                    to="/register-school"
                    className={`mt-8 inline-flex items-center justify-center rounded-xl px-5 py-2.5 text-sm font-medium transition-colors ${
                      isHighlight
                        ? "bg-primary text-primary-foreground hover:opacity-90"
                        : "border border-border bg-card text-foreground hover:bg-secondary"
                    }`}
                  >
                    {isFree ? "Get started free" : "Start free trial"}
                  </Link>
                </article>
              </Reveal>
            );
          })}

          {/* Custom plan card */}
          <Reveal delay={(PRICING_TIERS.length % 3) * 70}>
            <article className="flex h-full flex-col rounded-2xl border border-border bg-background p-6 shadow-card sm:p-7">
              <h3 className="font-display text-lg font-semibold text-foreground">Custom</h3>
              <p className="mt-1 text-sm text-muted-foreground">Multi-school groups &amp; large networks</p>
              <div className="mt-6">
                <span className="numeric text-3xl font-semibold text-foreground">Let's talk</span>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                Tailored pricing for school groups, trusts and large deployments.
              </p>
              <ul className="mt-6 space-y-3 text-sm text-muted-foreground">
                <li className="flex gap-3">
                  <span className="mt-2 h-px w-4 shrink-0 bg-brass/70" aria-hidden="true" />
                  <span>Everything in Large</span>
                </li>
                <li className="flex gap-3">
                  <span className="mt-2 h-px w-4 shrink-0 bg-brass/70" aria-hidden="true" />
                  <span>Multi-school management</span>
                </li>
                <li className="flex gap-3">
                  <span className="mt-2 h-px w-4 shrink-0 bg-brass/70" aria-hidden="true" />
                  <span>Dedicated account contact</span>
                </li>
              </ul>
              <Link
                to="/register-school"
                className="mt-8 inline-flex items-center justify-center rounded-xl border border-border bg-card px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
              >
                Contact us
              </Link>
            </article>
          </Reveal>
        </div>

        <Reveal delay={120}>
          <p className="mt-8 text-sm text-muted-foreground">
            All prices in naira. The annual management fee (from year 2) keeps hosting, updates,
            support and the AI, SMS and WhatsApp services running. If you skip it, your school
            keeps its data and core features. Free plan is limited to our first 10 schools.
            Struck-through figures are the regular licence price outside the Founding School
            Program.
          </p>
        </Reveal>
      </div>
    </section>
  );
}

export default Pricing;
