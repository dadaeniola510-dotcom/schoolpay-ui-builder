import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Reveal } from "@/components/motion/Reveal";

const FAQS = [
  {
    q: "What is SchoolPay Lite?",
    a: "SchoolPay Lite is a school management platform for Nigerian schools. It brings fee collection, attendance, exams, report cards, homework, parent communication, AI study assistance and administration into one secure, web-based system.",
  },
  {
    q: "Can multiple schools use one account?",
    a: "Yes. SchoolPay Lite supports multi-school and multi-campus management. Owners can manage multiple campuses under one account, with campus-scoped roles keeping each site independent.",
  },
  {
    q: "Can I manage multiple campuses?",
    a: "Yes. Owners can create, edit and archive campuses. Each campus can have its own classes, staff and pupil records. Campus-assigned principals see only their campus.",
  },
  {
    q: "Can parents pay school fees online?",
    a: "Yes. Parents can pay online via Paystack when the school enables it. Every payment reconciles automatically against the correct invoice — no manual ledger work.",
  },
  {
    q: "Can schools accept manual payments?",
    a: "Yes. Parents can declare bank transfers and cash payments through the portal. Finance staff then verify and approve each declaration. This handles the reality of Nigerian school payments — bank transfers, part-payments and cash.",
  },
  {
    q: "What happens when a parent overpays?",
    a: "Overpayments automatically become fee credits. These credits carry forward to the next term and auto-apply to new invoices. Finance staff can also manually allocate credits toward specific invoices.",
  },
  {
    q: "Can fee credit carry forward?",
    a: "Yes. When a new term's invoice is created, any available credit from a previous overpayment is automatically applied to reduce the outstanding balance.",
  },
  {
    q: "Does SchoolPay Lite support exams and CBT?",
    a: "Yes. Teachers can create exams and computer-based tests (CBT). Students take them online, and scores can be recorded and computed automatically.",
  },
  {
    q: "Is there an AI Study Assistant?",
    a: "Yes. Every student gets access to an AI Study Assistant powered by a modern AI language model. It supports multiple study modes — Tutor, Homework, Research, Calculator, Revision and Quiz — with markdown, maths notation and optional web research with cited sources.",
  },
  {
    q: "Can teachers and finance staff have different permissions?",
    a: "Yes. SchoolPay Lite uses role-based access control. Teachers see attendance, homework and gradebooks. Finance staff see payment approvals, fee credits and finance reports. Principals and owners see broader school-wide data. Each role's access is enforced server-side.",
  },
  {
    q: "How does the free trial work?",
    a: "Every school starts with a 14-day free trial. No credit card is required to start. After the trial, the school has a short grace period to buy its licence before access is paused (data is never deleted).",
  },
  {
    q: "How much does SchoolPay Lite cost?",
    a: "Every school is different, so your price is worked out for your school. Register your school, enter your details, including your pupil count, and you get a custom price. It is one licence paid once, not a monthly subscription, and the first year of hosting, updates and support is included. From year 2 a small annual management fee, based on your school's size, keeps everything running. The 14-day free trial costs nothing.",
  },
];

export function FAQ() {
  return (
    <section id="faq" className="border-t border-border/70">
      <div className="mx-auto w-full max-w-3xl px-5 py-20 sm:px-8 sm:py-24">
        <Reveal>
          <h2 className="font-display text-3xl leading-tight font-semibold tracking-tight text-balance text-foreground sm:text-4xl">
            Frequently asked questions
          </h2>
          <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
            Everything you need to know about running your school on SchoolPay Lite.
          </p>
        </Reveal>

        <Reveal delay={80}>
          <Accordion type="single" collapsible className="mt-10">
            {FAQS.map((f, i) => (
              <AccordionItem key={f.q} value={`item-${i}`} className="border-border/70">
                <AccordionTrigger className="text-left font-display text-base font-semibold text-foreground hover:no-underline">
                  {f.q}
                </AccordionTrigger>
                <AccordionContent className="text-sm leading-relaxed text-muted-foreground">
                  {f.a}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </Reveal>
      </div>
    </section>
  );
}

export default FAQ;
