import { Link } from "@tanstack/react-router";

import { Reveal } from "@/components/motion/Reveal";
import {
  FOUNDING_DISCOUNT_PERCENT,
  FOUNDING_LICENCE_PRICE,
  FOUNDING_SCHOOL_LIMIT,
  INCLUDED_SUPPORT_MONTHS,
  LICENCE_PRICE,
  PRICING_TIERS,
  formatNaira,
} from "@/lib/pricing";

const INCLUDED = [
  "Fee collection, reminders and payment plans",
  "Attendance, report cards and CBT exams",
  "Parent, teacher, finance and student portals",
  "AI Study Assistant and AI result analysis",
  "Your own school website and branding",
  `${INCLUDED_SUPPORT_MONTHS} months of hosting, updates and support`,
];

export function Pricing() {
  return (
    <section id="pricing" className="border-t border-border/70 bg-card">
      <div className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
        <Reveal>
          <h2 className="max-w-2xl font-display text-3xl leading-tight font-semibold tracking-tight text-balance text-foreground sm:text-4xl">
            One licence. Pay once. The first year is on us.
          </h2>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">
            Every school pays the same one-time licence, in naira, and gets every feature. From
            year 2, a small annual management fee that grows with your school keeps everything
            running. Every school starts with a 14-day free trial — no credit card required.
          </p>
        </Reveal>

        <Reveal delay={80}>
          <div className="mt-6 max-w-3xl rounded-2xl border border-brass/40 bg-brass-soft/40 px-5 py-4 text-sm leading-relaxed text-foreground">
            <strong>Founding School Program</strong> — {FOUNDING_DISCOUNT_PERCENT}% off your
            licence and your management fee locked in for life. Limited to our first{" "}
            {FOUNDING_SCHOOL_LIMIT} schools.
          </div>
        </Reveal>

        <div className="mt-12 grid gap-5 lg:grid-cols-5">
          {/* Licence card */}
          <Reveal className="lg:col-span-3">
            <article className="flex h-full flex-col rounded-2xl border border-brass/50 bg-background p-6 ring-1 ring-brass/25 shadow-lift sm:p-8">
              <h3 className="font-display text-lg font-semibold text-foreground">
                SchoolPay Lite licence
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">
                One price for every school, whatever its size.
              </p>
              <div className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="numeric text-sm text-muted-foreground line-through">
                  {formatNaira(LICENCE_PRICE)}
                </span>
                <span className="numeric text-4xl font-semibold text-foreground">
                  {formatNaira(FOUNDING_LICENCE_PRICE)}
                </span>
                <span className="text-sm text-muted-foreground">one-time, founding price</span>
              </div>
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
                Start free trial
              </Link>
            </article>
          </Reveal>

          {/* Management fee by size */}
          <Reveal delay={80} className="lg:col-span-2">
            <article className="flex h-full flex-col rounded-2xl border border-border bg-background p-6 shadow-card sm:p-7">
              <h3 className="font-display text-lg font-semibold text-foreground">
                Annual management fee
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">
                From year 2, by school size. Pays for hosting, daily backups and security, support,
                updates and the AI assistant on free models. Premium AI is an optional extra.
              </p>
              <dl className="mt-5 divide-y divide-border/70 text-sm">
                {PRICING_TIERS.map((t) => (
                  <div key={t.name} className="flex items-baseline justify-between gap-3 py-3">
                    <dt className="text-foreground">
                      {t.name}
                      <span className="block text-xs text-muted-foreground">{t.pupils}</span>
                    </dt>
                    <dd className="numeric font-medium text-foreground">
                      {formatNaira(t.managementFee)}
                      {t.name === "Large" ? "+" : ""}
                      <span className="text-xs font-normal text-muted-foreground"> /year</span>
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-auto pt-4 text-xs leading-relaxed text-muted-foreground">
                Multi-school groups and trusts:{" "}
                <Link to="/register-school" className="underline">
                  contact us
                </Link>{" "}
                for tailored pricing.
              </p>
            </article>
          </Reveal>
        </div>

        <Reveal delay={120}>
          <p className="mt-8 text-sm text-muted-foreground">
            All prices in naira. Your school&apos;s size is based on its real pupil count. If you
            skip the management fee, your school keeps its data and core features. The struck-through
            figure is the regular licence price outside the Founding School Program.
          </p>
        </Reveal>
      </div>
    </section>
  );
}

export default Pricing;
