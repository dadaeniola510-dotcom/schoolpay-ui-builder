import { createFileRoute, Link } from "@tanstack/react-router";

import { Reveal } from "@/components/motion/Reveal";
import { PublicShell } from "@/components/layout/PublicShell";
import { FEATURE_GROUPS } from "@/lib/features-data";

export const Route = createFileRoute("/features")({
  head: () => ({
    meta: [
      { title: "All Features — SchoolPay Lite" },
      {
        name: "description",
        content:
          "Every feature in SchoolPay Lite — academics, finance, communication, AI study tools and administration for Nigerian schools.",
      },
      { property: "og:title", content: "All Features — SchoolPay Lite" },
      {
        property: "og:description",
        content:
          "Every feature in SchoolPay Lite — exams, fees, payments, attendance, report cards, homework, AI study tools and more.",
      },
    ],
  }),
  component: FeaturesPage,
});

function FeaturesPage() {
  return (
    <PublicShell>
      <div className="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 sm:py-20">
        <Reveal>
          <h1 className="font-display text-3xl leading-tight font-semibold tracking-tight text-balance text-foreground sm:text-4xl lg:text-5xl">
            Every feature, in one place.
          </h1>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">
            Academics, finance, communication, AI tools and administration — 24 features
            built for Nigerian schools and the way they actually work.
          </p>
        </Reveal>

        <div className="mt-12 space-y-10">
          {FEATURE_GROUPS.map((group, gi) => (
            <Reveal key={group.id} delay={gi * 60}>
              <div className="flex items-center gap-3 border-b border-border/70 pb-3">
                <span className="grid size-8 place-items-center rounded-lg bg-navy text-brass">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d={group.icon} />
                  </svg>
                </span>
                <h2 className="font-display text-xl font-semibold text-foreground">{group.name}</h2>
              </div>
              <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {group.features.map((f, fi) => (
                  <Reveal key={f.label} delay={fi * 50}>
                    <article className="flex h-full flex-col rounded-xl border border-border bg-card p-5 shadow-card transition-shadow hover:shadow-lift sm:p-6">
                      <span className="numeric text-xs text-brass">{f.label}</span>
                      <h3 className="mt-3 font-display text-base font-semibold text-foreground">{f.title}</h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{f.body}</p>
                    </article>
                  </Reveal>
                ))}
              </div>
            </Reveal>
          ))}
        </div>

        <div className="mt-14 border-t border-border pt-8">
          <Link
            to="/register-school"
            className="inline-flex items-center justify-center rounded-xl bg-primary px-6 py-3 text-sm font-medium text-primary-foreground shadow-lift transition-transform hover:-translate-y-0.5"
          >
            Start Free Trial
          </Link>
          <Link
            to="/"
            className="ml-4 text-sm text-brass underline underline-offset-2 hover:text-brass/80"
          >
            &larr; Back to homepage
          </Link>
        </div>
      </div>
    </PublicShell>
  );
}
