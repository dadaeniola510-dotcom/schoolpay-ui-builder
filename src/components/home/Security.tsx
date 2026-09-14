import { Reveal } from "@/components/motion/Reveal";

const POINTS = [
  {
    title: "Role-Based Access",
    body: "Owner, principal, finance, teacher, parent and student — each sees only what their role permits, enforced server-side.",
    icon: "M9 12l2 2 4-4 M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3",
  },
  {
    title: "School Data Isolation",
    body: "Row-level security isolates every school's records. Staff at one school cannot see data from another — enforced at the database level.",
    icon: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z",
  },
  {
    title: "Protected Financial Records",
    body: "Payment records, fee credits and reversals are server-authoritative. The client never supplies amounts, statuses or identity.",
    icon: "M12 2v20 M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6",
  },
  {
    title: "Secure Payment Processing",
    body: "Paystack handles online payments on their secure infrastructure. We never see or store card details. Server keys never reach the browser.",
    icon: "M12 15v2 M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z",
  },
  {
    title: "Audit Trails",
    body: "Every payment, approval, credit and reversal is logged with actor, timestamp and details. A complete, reviewable history.",
    icon: "M9 11l3 3L22 4 M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11",
  },
  {
    title: "Protected Student Data",
    body: "Student records, AI conversations and personal data are scoped to each student under row-level security policies.",
    icon: "M22 10v6M2 10l10-5 10 5-10 5z",
  },
];

export function Security() {
  return (
    <section id="security" className="border-t border-border/70">
      <div className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
        <Reveal>
          <h2 className="max-w-2xl font-display text-3xl leading-tight font-semibold tracking-tight text-balance text-foreground sm:text-4xl">
            Security that's built in, not bolted on.
          </h2>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">
            SchoolPay Lite is designed around data protection at every layer — from
            database policies to server-only key handling to role-scoped access.
          </p>
        </Reveal>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {POINTS.map((p, i) => (
            <Reveal key={p.title} delay={(i % 3) * 70}>
              <article className="flex h-full flex-col rounded-2xl border border-border bg-card p-6 shadow-card sm:p-7">
                <span className="grid size-10 place-items-center rounded-xl bg-emerald-soft/50 text-emerald">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d={p.icon} />
                  </svg>
                </span>
                <h3 className="mt-4 font-display text-lg font-semibold text-foreground">{p.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{p.body}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

export default Security;
