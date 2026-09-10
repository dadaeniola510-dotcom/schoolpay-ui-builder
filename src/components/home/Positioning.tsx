import { Reveal } from "@/components/motion/Reveal";

const NOTES = [
  {
    title: "Priced for a Nigerian private school",
    body: "Plans are set in naira against pupil numbers, not per-seat licences quoted abroad. A 90-pupil school pays a 90-pupil price.",
  },
  {
    title: "Built around the term",
    body: "First, second and third term, part-payments, carried-over balances and mid-term admissions are ordinary cases here, not workarounds.",
  },
  {
    title: "Works the way your office already works",
    body: "Bank transfers, part payments and a bursar who knows every parent by name. SchoolPay Lite records that reality instead of replacing it.",
  },
];

export function Positioning() {
  return (
    <section className="border-t border-border/70">
      <div className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <Reveal className="min-w-0">
            <h2 className="font-display text-3xl leading-tight font-semibold tracking-tight text-balance text-foreground sm:text-4xl">
              Made for the independent school down the road.
            </h2>
            <p className="mt-5 max-w-md text-lg leading-relaxed text-muted-foreground">
              Not an enterprise ERP, and not a spreadsheet with a login. SchoolPay Lite is
              scoped for proprietors running one campus of a few hundred pupils, who need
              money and records to agree at the end of every term.
            </p>
          </Reveal>

          <div className="min-w-0 space-y-4">
            {NOTES.map((n, i) => (
              <Reveal key={n.title} delay={80 * i}>
                <article className="rounded-2xl border border-border bg-card p-6 shadow-soft sm:p-7">
                  <h3 className="font-display text-lg font-semibold text-foreground">{n.title}</h3>
                  <p className="mt-2 text-[0.95rem] leading-relaxed text-muted-foreground">{n.body}</p>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export default Positioning;
