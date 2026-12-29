import { Link } from "@tanstack/react-router";

import { Reveal } from "@/components/motion/Reveal";
import { HOMEPAGE_HIGHLIGHTS } from "@/lib/features-data";

export function Features() {
  return (
    <section id="features" className="border-t border-border/70">
      <div className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
        <Reveal>
          <h2 className="max-w-2xl font-display text-3xl leading-tight font-semibold tracking-tight text-balance text-foreground sm:text-4xl">
            Everything the school office handles, in one platform.
          </h2>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">
            Academics, finance, communication, AI tools and administration — built for
            Nigerian schools and the way they actually work.
          </p>
        </Reveal>

        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {HOMEPAGE_HIGHLIGHTS.map((f, i) => (
            <Reveal key={f.label} delay={i * 50}>
              <article className="flex h-full flex-col rounded-xl border border-border bg-card p-5 shadow-card transition-shadow hover:shadow-lift sm:p-6">
                <span className="numeric text-xs text-brass">{String(i + 1).padStart(2, "0")}</span>
                <h4 className="mt-3 font-display text-base font-semibold text-foreground">{f.title}</h4>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{f.body}</p>
              </article>
            </Reveal>
          ))}
        </div>

        <Reveal delay={100}>
          <div className="mt-10">
            <Link
              to="/features"
              className="inline-flex items-center gap-2 text-sm font-medium text-brass transition-colors hover:text-brass/80"
            >
              View all 24 features
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12h14M12 5l7 7-7 7" />
              </svg>
            </Link>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export default Features;
