import { Reveal } from "@/components/motion/Reveal";

const FLOW = [
  { step: "Parent Payment", desc: "Parent pays online via Paystack or declares a bank transfer.", icon: "M12 2v20 M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" },
  { step: "Verification", desc: "Paystack verifies online payments instantly. Manual declarations are reviewed by finance staff.", icon: "M22 11.08V12a10 10 0 1 1-5.93-9.14 M22 4 12 14.01 9 11.01" },
  { step: "Finance Processing", desc: "Approved payments are applied to the correct invoice. Overpayments create fee credits.", icon: "M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" },
  { step: "Fee Balance", desc: "The pupil's balance updates automatically — part-paid, fully paid, or carrying credit.", icon: "M9 11l3 3L22 4" },
  { step: "Credit & Carry-Forward", desc: "Unused credits carry forward and auto-apply to next term's invoice. Reversals are audited, never deleted.", icon: "M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" },
];

const POINTS = [
  "Online Paystack payments with automatic reconciliation",
  "Manual payment declarations reviewed and approved by finance staff",
  "Automatic fee balance updates — no manual ledger work",
  "Overpayments become credits that carry forward to next term",
  "Every payment generates a receipt with a unique reference",
  "Reversals roll back invoice applications safely; consumed credits are flagged for review",
];

export function FinanceFeature() {
  return (
    <section id="finance" className="border-t border-border/70 bg-card">
      <div className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
        <Reveal>
          <span className="inline-flex items-center gap-2 rounded-full border border-brass/30 bg-brass-soft/40 px-3 py-1 text-xs font-medium tracking-wide text-foreground uppercase">
            Finance
          </span>
          <h2 className="mt-5 max-w-2xl font-display text-3xl leading-tight font-semibold tracking-tight text-balance text-foreground sm:text-4xl">
            Fee collection that reconciles itself.
          </h2>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">
            From parent payment to verified fee balance — without a single notebook or
            WhatsApp screenshot. Every naira is tracked, receipted and audit-ready.
          </p>
        </Reveal>

        {/* Visual flow */}
        <Reveal delay={80}>
          <div className="mt-12 rounded-2xl border border-border bg-background p-6 shadow-card sm:p-8">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-stretch">
              {FLOW.map((f, i) => (
                <div key={f.step} className="flex flex-1 items-center gap-4 lg:flex-col lg:text-center">
                  <div className="flex items-center gap-4 lg:flex-col">
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-brass/30 bg-brass-soft/40 text-brass">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d={f.icon} />
                      </svg>
                    </span>
                    <div className="min-w-0 lg:mt-3">
                      <p className="font-display text-sm font-semibold text-foreground">{f.step}</p>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{f.desc}</p>
                    </div>
                  </div>
                  {i < FLOW.length - 1 && (
                    <span className="hidden text-muted-foreground lg:block lg:mt-2" aria-hidden="true">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14 M12 5l7 7-7 7"/></svg>
                    </span>
                  )}
                  {i < FLOW.length - 1 && (
                    <span className="mx-auto text-muted-foreground lg:hidden" aria-hidden="true">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14 M5 12l7 7 7-7"/></svg>
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </Reveal>

        {/* Feature points */}
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {POINTS.map((p, i) => (
            <Reveal key={p} delay={i * 50}>
              <div className="flex h-full items-start gap-3 rounded-xl border border-border bg-card p-5 shadow-card">
                <span className="mt-1 grid size-5 shrink-0 place-items-center rounded-full bg-emerald-soft/50 text-emerald">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                </span>
                <p className="text-sm leading-relaxed text-foreground">{p}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

export default FinanceFeature;
