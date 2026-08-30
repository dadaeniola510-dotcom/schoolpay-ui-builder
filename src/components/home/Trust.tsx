import { VerifiedBadge } from "@/components/brand/VerifiedBadgeHome";
import { CountUp } from "@/components/motion/CountUp";
import { Reveal } from "@/components/motion/Reveal";

const STEPS = [
  {
    title: "Submit your registration",
    body: "Upload your CAC certificate or your State Ministry of Education approval, along with the proprietor's details.",
  },
  {
    title: "Super Admin review",
    body: "A SchoolPay Lite Super Admin checks the documents against the school named on the account before anything goes live.",
  },
  {
    title: "Verified mark issued",
    body: "Approved schools carry the verified seal on their portal and receipts, so parents know exactly who they are paying.",
  },
];

export function Trust() {
  return (
    <section id="trust" className="border-t border-border/70">
      <div className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
          <div className="min-w-0">
            <Reveal>
              <h2 className="font-display text-3xl leading-tight font-semibold tracking-tight text-balance text-foreground sm:text-4xl">
                No school goes live unverified.
              </h2>
              <p className="mt-5 max-w-md text-lg leading-relaxed text-muted-foreground">
                Parents should never wonder whether an account belongs to the school. Every
                school on SchoolPay Lite passes a document review before it can collect a naira.
              </p>
            </Reveal>

            <ol className="mt-10 space-y-6">
              {STEPS.map((s, i) => (
                <Reveal key={s.title} delay={70 * i} as="li">
                  <div className="flex gap-5">
                    <span className="numeric mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full border border-border text-xs text-muted-foreground">
                      {i + 1}
                    </span>
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-semibold text-foreground">{s.title}</h3>
                      <p className="mt-1.5 text-[0.95rem] leading-relaxed text-muted-foreground">{s.body}</p>
                    </div>
                  </div>
                </Reveal>
              ))}
            </ol>

            <Reveal delay={220}>
              <div className="mt-10 inline-flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-soft">
                <span className="size-2 rounded-full bg-emerald" aria-hidden="true" />
                <span className="text-sm text-foreground">
                  Support SLA — <span className="text-muted-foreground">We respond within 2 hours</span>
                </span>
              </div>
            </Reveal>
          </div>

          <Reveal delay={120} className="min-w-0">
            <div className="rounded-2xl border border-border bg-card p-8 shadow-lifted sm:p-10">
              <div className="flex items-center gap-4">
                <VerifiedBadge size={64} />
                <div className="min-w-0">
                  <p className="font-display text-lg font-semibold text-foreground">Verified school</p>
                  <p className="numeric text-xs text-muted-foreground">CAC / STATE MOE REVIEWED</p>
                </div>
              </div>

              <div className="rule-brass my-8 h-px w-full" aria-hidden="true" />

              <dl className="grid gap-8 sm:grid-cols-3">
                <div>
                  <dt className="text-xs tracking-[0.14em] text-muted-foreground uppercase">Schools</dt>
                  <dd className="mt-2 font-display text-3xl font-semibold text-foreground">
                    <CountUp to={24} suffix="+" />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs tracking-[0.14em] text-muted-foreground uppercase">Pupils</dt>
                  <dd className="mt-2 font-display text-3xl font-semibold text-foreground">
                    <CountUp to={6800} suffix="+" />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs tracking-[0.14em] text-muted-foreground uppercase">Processed</dt>
                  <dd className="mt-2 font-display text-3xl font-semibold text-foreground">
                    <CountUp to={310} prefix="₦" suffix="M" />
                  </dd>
                </div>
              </dl>

              <p className="mt-8 text-xs leading-relaxed text-muted-foreground">
                Illustrative figures shown while our first cohort of schools onboards.
              </p>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

export default Trust;
