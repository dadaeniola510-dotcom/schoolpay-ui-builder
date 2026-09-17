import { Link } from "@tanstack/react-router";

import { Reveal } from "@/components/motion/Reveal";
import { ProductShowcase } from "@/components/home/ProductShowcase";

export function Hero() {
  return (
    <section className="relative overflow-hidden">
      {/* Subtle gradient backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(60% 50% at 80% 0%, color-mix(in oklab, var(--color-brass) 6%, transparent), transparent), radial-gradient(50% 40% at 0% 30%, color-mix(in oklab, var(--color-emerald) 5%, transparent), transparent)",
        }}
      />

      <div className="relative mx-auto grid w-full max-w-6xl gap-14 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-center lg:gap-8">
        {/* Text column */}
        <div className="min-w-0">
          <Reveal>
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
              <span className="inline-block size-1.5 rounded-full bg-emerald" aria-hidden="true" />
              Built for Nigerian schools
            </span>
          </Reveal>

          <Reveal delay={80}>
            <h1 className="mt-6 font-display text-4xl leading-[1.05] font-semibold tracking-tight text-balance text-foreground sm:text-5xl lg:text-6xl">
              Everything Your School Needs. In One Place.
            </h1>
          </Reveal>

          <Reveal delay={160}>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground">
              SchoolPay Lite helps schools manage students, parents, teachers, attendance,
              fees, payments, exams, homework, communication, reports and AI study
              assistance — all from one secure platform.
            </p>
          </Reveal>

          <Reveal delay={240}>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                to="/register-school"
                className="inline-flex items-center justify-center rounded-xl bg-primary px-6 py-3 text-sm font-medium text-primary-foreground shadow-lift transition-transform hover:-translate-y-0.5"
              >
                Start Free Trial
              </Link>
              <a
                href="#how-it-works"
                className="inline-flex items-center justify-center rounded-xl border border-border bg-card px-6 py-3 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
              >
                See How It Works
              </a>
            </div>
          </Reveal>

          <Reveal delay={320}>
            <p className="mt-5 text-sm text-muted-foreground">
              No credit card required · 14-day free trial on all paid plans
            </p>
          </Reveal>

          <Reveal delay={400}>
            <p className="mt-3 text-sm font-medium text-foreground/80">
              Currently onboarding schools for the 2026/2027 session.
            </p>
          </Reveal>
        </div>

        {/* Product visual column */}
        <Reveal delay={200} className="mt-8 lg:mt-0">
          <ProductShowcase />
        </Reveal>
      </div>
    </section>
  );
}

export default Hero;
