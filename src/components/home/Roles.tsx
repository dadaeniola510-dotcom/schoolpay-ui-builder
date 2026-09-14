import { Reveal } from "@/components/motion/Reveal";

const ROLES = [
  {
    title: "School Owners",
    body: "See every campus at a glance — collections, arrears, enrolment and subscription status. Manage campuses, staff roles and payment settings from one place.",
    icon: "M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  },
  {
    title: "Principals",
    body: "Run academics end-to-end — pupils, classes, subjects, teachers, attendance, exams, report cards, communication and fee oversight.",
    icon: "M22 10v6M2 10l10-5 10 5-10 5z",
  },
  {
    title: "Teachers",
    body: "Mark attendance, assign homework, record scores, manage exams and track your pupils — all from a clean, focused dashboard.",
    icon: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 7a4 4 0 1 0 0 .01 M22 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75",
  },
  {
    title: "Finance Staff",
    body: "Approve manual payments, manage fee structures and credits, generate finance reports and keep the ledger audit-ready.",
    icon: "M12 2v20 M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6",
  },
  {
    title: "Parents",
    body: "Check fee balances, pay online, see receipts, track attendance and results — without calling the school office.",
    icon: "M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.29 1.51 4.04 3 5.5l7 7Z",
  },
  {
    title: "Students",
    body: "Access an AI Study Assistant, take CBT exams, view homework, check results and track your own progress.",
    icon: "M22 10v6M2 10l10-5 10 5-10 5z M6 12v5 M10 12v5 M14 12v5 M18 12v5",
  },
];

export function Roles() {
  return (
    <section id="roles" className="border-t border-border/70 bg-card">
      <div className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
        <Reveal>
          <h2 className="max-w-2xl font-display text-3xl leading-tight font-semibold tracking-tight text-balance text-foreground sm:text-4xl">
            Built for the people who run schools.
          </h2>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">
            Every role gets a focused dashboard with exactly the access they need —
            nothing more, nothing less.
          </p>
        </Reveal>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {ROLES.map((r, i) => (
            <Reveal key={r.title} delay={(i % 3) * 70}>
              <article className="flex h-full flex-col rounded-2xl border border-border bg-background p-6 shadow-card transition-shadow hover:shadow-lift sm:p-7">
                <span className="grid size-10 place-items-center rounded-xl bg-navy text-brass">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d={r.icon} />
                  </svg>
                </span>
                <h3 className="mt-4 font-display text-lg font-semibold text-foreground">{r.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{r.body}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

export default Roles;
