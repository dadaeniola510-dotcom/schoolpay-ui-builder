import { Reveal } from "@/components/motion/Reveal";

const BEFORE = [
  "Fees arrive as cash, transfers and part-payments across three different accounts.",
  "A bursar's notebook holds the only reliable record of who has paid what.",
  "Term-end reconciliation means cross-checking tellers, ledgers and WhatsApp screenshots by hand.",
  "Parents call the school for balances the office cannot confirm on the spot.",
];

const AFTER = [
  "Every payment lands against a pupil with a unique reference the moment it is made.",
  "The ledger updates itself — balances, part-payments and plans are always current.",
  "Reconciliation is a screen, not a weekend: filter by class, term or payment status.",
  "Parents see their own balance and receipts without phoning the bursar.",
];

export function ProblemSolution() {
  return (
    <section id="how-it-works" className="border-t border-border/70 bg-card">
      <div className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
        <Reveal>
          <h2 className="max-w-2xl font-display text-3xl leading-tight font-semibold tracking-tight text-balance text-foreground sm:text-4xl">
            The termly fee reconciliation, before and after.
          </h2>
        </Reveal>

        <div className="mt-12 grid gap-6 lg:grid-cols-2">
          <Reveal delay={60}>
            <div className="h-full rounded-2xl border border-border bg-background p-7 sm:p-9">
              <p className="text-xs font-medium tracking-[0.16em] text-muted-foreground uppercase">
                How it runs today
              </p>
              <ul className="mt-6 space-y-5">
                {BEFORE.map((line) => (
                  <li key={line} className="flex gap-4 text-[0.975rem] leading-relaxed text-muted-foreground">
                    <span className="mt-2.5 h-px w-6 shrink-0 bg-border" aria-hidden="true" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>

          <Reveal delay={140}>
            <div className="h-full rounded-2xl border border-emerald/30 bg-emerald-soft/40 p-7 shadow-soft sm:p-9">
              <p className="text-xs font-medium tracking-[0.16em] text-emerald uppercase">
                How it runs on SchoolPay Lite
              </p>
              <ul className="mt-6 space-y-5">
                {AFTER.map((line) => (
                  <li key={line} className="flex gap-4 text-[0.975rem] leading-relaxed text-foreground">
                    <span className="mt-2.5 h-px w-6 shrink-0 bg-emerald/60" aria-hidden="true" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

export default ProblemSolution;
