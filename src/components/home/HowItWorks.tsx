import { Reveal } from "@/components/motion/Reveal";

const STEPS = [
  {
    num: "01",
    title: "Create your school",
    body: "Register your school in minutes. A Super Admin reviews your CAC certificate or State Ministry of Education approval before anything goes live.",
  },
  {
    num: "02",
    title: "Set up staff, students and fees",
    body: "Add your classes, fee structures, teachers and pupils. Assign roles — owner, principal, finance staff, teacher — each with the right access.",
  },
  {
    num: "03",
    title: "Invite parents and teachers",
    body: "Send invite links. Parents create accounts to see balances, pay fees and track their children. Teachers get their class registers and gradebooks.",
  },
  {
    num: "04",
    title: "Run your school from one dashboard",
    body: "Collections, arrears, attendance, results, communication and AI study tools — all live, all in one place, from any device.",
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="border-t border-border/70 bg-card">
      <div className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
        <Reveal>
          <h2 className="font-display text-3xl leading-tight font-semibold tracking-tight text-balance text-foreground sm:text-4xl">
            How it works
          </h2>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">
            From sign-up to your first fee collection in four simple steps.
          </p>
        </Reveal>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <Reveal key={s.num} delay={i * 70}>
              <article className="flex h-full flex-col rounded-2xl border border-border bg-background p-6 shadow-card sm:p-7">
                <span className="numeric text-2xl font-semibold text-brass">{s.num}</span>
                <h3 className="mt-4 font-display text-lg font-semibold text-foreground">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

export default HowItWorks;
