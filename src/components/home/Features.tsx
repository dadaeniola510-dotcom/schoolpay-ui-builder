import { Reveal } from "@/components/motion/Reveal";
import { TiltCard } from "@/components/motion/TiltCard";

const FEATURES = [
  {
    label: "01",
    title: "Fee collection",
    body: "Each pupil gets a unique payment reference so every transfer reconciles itself against the right invoice.",
  },
  {
    label: "02",
    title: "Payment reminders",
    body: "Scheduled, polite reminders to parents with outstanding balances — sent for you, logged for the office.",
  },
  {
    label: "03",
    title: "Attendance",
    body: "Class registers marked in seconds, with termly attendance that feeds straight into report cards.",
  },
  {
    label: "04",
    title: "Report cards",
    body: "Termly results assembled per class, with position, comments and a clean printable sheet.",
  },
  {
    label: "05",
    title: "Principal's dashboard",
    body: "Collections, arrears, enrolment and attendance for the whole school on one screen, updated live.",
  },
  {
    label: "06",
    title: "Student portal",
    body: "Parents and pupils check balances, receipts, attendance and results without calling the bursar.",
  },
  {
    label: "07",
    title: "Payment Plans",
    body: "Split a term's fees into agreed instalments, track each one, and see exactly who is on schedule.",
  },
];

export function Features() {
  return (
    <section id="features" className="border-t border-border/70 bg-card">
      <div className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
        <Reveal>
          <h2 className="max-w-2xl font-display text-3xl leading-tight font-semibold tracking-tight text-balance text-foreground sm:text-4xl">
            Everything the school office handles, in one place.
          </h2>
        </Reveal>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => (
            <Reveal key={f.title} delay={(i % 3) * 70}>
              <TiltCard className="h-full">
                <article className="flex h-full flex-col rounded-2xl border border-border bg-background p-6 shadow-soft transition-shadow hover:shadow-lifted sm:p-7">
                  <span className="numeric text-xs text-brass">{f.label}</span>
                  <h3 className="mt-4 font-display text-lg font-semibold text-foreground">{f.title}</h3>
                  <p className="mt-2 text-[0.95rem] leading-relaxed text-muted-foreground">{f.body}</p>
                </article>
              </TiltCard>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

export default Features;
