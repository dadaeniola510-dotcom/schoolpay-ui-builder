import { Reveal } from "@/components/motion/Reveal";

type Feature = { label: string; title: string; body: string };
type Group = { id: string; name: string; icon: string; features: Feature[] };

const GROUPS: Group[] = [
  {
    id: "academics",
    name: "Academics",
    icon: "M22 10v6M2 10l10-5 10 5-10 5z M2 10v6l10 5 10-5v-6",
    features: [
      { label: "01", title: "Exams & CBT", body: "Create exams and computer-based tests. Teachers set questions; students take them online with automatic grading." },
      { label: "02", title: "Scores & Gradebook", body: "Record and compute scores per subject, per class. Position, grades and averages are calculated automatically." },
      { label: "03", title: "Report Cards", body: "Termly report cards assembled per class — position, teacher comments, attendance and a clean printable sheet." },
      { label: "04", title: "Homework", body: "Assign, publish and track homework. Students submit; teachers review and mark — all in one place." },
      { label: "05", title: "Attendance", body: "Class registers marked in seconds. Termly attendance feeds straight into report cards." },
    ],
  },
  {
    id: "finance",
    name: "Finance",
    icon: "M12 2v20 M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6",
    features: [
      { label: "06", title: "Fee Management", body: "Set fee structures per class and term. Track invoices, part-payments, balances and arrears across the whole school." },
      { label: "07", title: "Paystack Payments", body: "Parents pay online via Paystack. Every payment reconciles automatically against the right invoice." },
      { label: "08", title: "Manual Payment Approval", body: "Parents declare bank transfers and cash. Finance staff verify and approve each one — no teller-chasing." },
      { label: "09", title: "Fee Credits & Carry-Forward", body: "Overpayments become credits that carry forward to the next term and auto-apply to new invoices." },
      { label: "10", title: "Payment Receipts", body: "Every approved payment generates a receipt with a unique reference — printable and shareable with parents." },
      { label: "11", title: "Finance Controls", body: "Dedicated finance dashboard with approvals, reports, credit allocation and audit-ready records." },
    ],
  },
  {
    id: "communication",
    name: "Communication",
    icon: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z",
    features: [
      { label: "12", title: "Parent Communication", body: "Parents see balances, receipts, attendance and results without phoning the bursar." },
      { label: "13", title: "School Announcements", body: "Post announcements visible to your school community through the parent portal." },
      { label: "14", title: "Notifications", body: "Automated notifications for fee reminders, homework and exam schedules." },
      { label: "15", title: "Reminders", body: "Scheduled, polite reminders to parents with outstanding balances — sent for you, logged for the office." },
    ],
  },
  {
    id: "ai",
    name: "AI",
    icon: "M12 2a7 7 0 0 0-7 7c0 2.38 1.19 4.47 3 5.74V17a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.26c1.81-1.27 3-3.36 3-5.74a7 7 0 0 0-7-7Z",
    features: [
      { label: "16", title: "AI Study Assistant", body: "Students get a personal AI tutor — ask questions, work through homework, research topics, quiz themselves." },
      { label: "17", title: "Study Modes", body: "Tutor, Homework, Research, Calculator, Revision and Quiz modes adapt the AI's approach to each task." },
      { label: "18", title: "Web Research", body: "Optional web research with cited sources so students can explore topics with reliable references." },
      { label: "19", title: "Markdown & Maths", body: "AI responses support formatted text, LaTeX maths, code blocks and diagrams for rich explanations." },
    ],
  },
  {
    id: "administration",
    name: "Administration",
    icon: "M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M9 22V12h6v10",
    features: [
      { label: "20", title: "Multi-School & Multi-Campus", body: "Manage multiple schools and campuses under one account. Campus-scoped roles keep each site independent." },
      { label: "21", title: "Role-Based Access", body: "Owner, principal, finance, teacher, parent and student — each sees only what their role permits." },
      { label: "22", title: "Security & RLS", body: "Row-level security isolates every school's data. Financial records and student data are protected by policy." },
      { label: "23", title: "School Public Homepage", body: "Every school gets a public homepage at {slug}.schoolpaylite.com.ng — or a custom domain." },
      { label: "24", title: "Subscription Management", body: "14-day free trial, then naira-priced monthly plans by pupil count. Cancel any time." },
    ],
  },
];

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

        <div className="mt-12 space-y-10">
          {GROUPS.map((group, gi) => (
            <Reveal key={group.id} delay={gi * 60}>
              <div className="flex items-center gap-3 border-b border-border/70 pb-3">
                <span className="grid size-8 place-items-center rounded-lg bg-navy text-brass">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d={group.icon} />
                  </svg>
                </span>
                <h3 className="font-display text-xl font-semibold text-foreground">{group.name}</h3>
              </div>
              <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {group.features.map((f, fi) => (
                  <Reveal key={f.label} delay={fi * 50}>
                    <article className="flex h-full flex-col rounded-xl border border-border bg-card p-5 shadow-card transition-shadow hover:shadow-lift sm:p-6">
                      <span className="numeric text-xs text-brass">{f.label}</span>
                      <h4 className="mt-3 font-display text-base font-semibold text-foreground">{f.title}</h4>
                      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{f.body}</p>
                    </article>
                  </Reveal>
                ))}
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

export default Features;
