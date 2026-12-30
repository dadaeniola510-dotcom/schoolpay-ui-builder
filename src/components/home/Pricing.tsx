import { Link } from "@tanstack/react-router";

import { QuoteCalculator } from "@/components/pricing/QuoteCalculator";
import { Reveal } from "@/components/motion/Reveal";

export function Pricing() {
  return (
    <section id="pricing" className="border-t border-border/70 bg-card">
      <div className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
        <Reveal>
          <h2 className="max-w-2xl font-display text-3xl leading-tight font-semibold tracking-tight text-balance text-foreground sm:text-4xl">
            A price made for your school.
          </h2>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">
            A school with 80 pupils and a school with 1,200 should not pay the same. Tell us your pupil count and see exactly what you
            would pay, line by line, in naira. One licence paid once, not a monthly subscription.
          </p>
        </Reveal>

        <Reveal delay={80}>
          <div className="mt-10 max-w-2xl rounded-2xl border border-brass/50 bg-background p-6 ring-1 ring-brass/25 shadow-lift sm:p-8">
            <QuoteCalculator />
            <Link
              to="/register-school"
              className="mt-8 inline-flex w-full items-center justify-center rounded-xl bg-primary px-5 py-3 text-sm font-medium text-primary-foreground transition-colors hover:opacity-90 sm:w-auto"
            >
              Start my free 14-day trial
            </Link>
            <p className="mt-3 text-xs text-muted-foreground">
              No credit card needed. Running several schools or campuses?{" "}
              <Link to="/contact" className="underline">Talk to us</Link> for a group price.
            </p>
          </div>
        </Reveal>

        <Reveal delay={120}>
          <p className="mt-8 max-w-2xl text-sm text-muted-foreground">
            All prices are in naira. Your final size is based on your school&apos;s real pupil count when you sign up. If you skip
            the yearly fee after year 1, your school keeps its data and core features.
          </p>
        </Reveal>
      </div>
    </section>
  );
}

export default Pricing;
