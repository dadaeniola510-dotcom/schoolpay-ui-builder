/**
 * Aurelia template — FAQ accordion, Contact section and footer.
 */
import { Link } from "@tanstack/react-router";
import { MapPin, Phone, Mail, Clock, ArrowRight } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

import type { SchoolSiteData } from "@/lib/school-homepage";
import { GraduationCap } from "lucide-react";

export function FaqSection() {
  const faqs = [
    {
      q: "When can my child start?",
      a: "We admit students at the start of each term and at other points in the year where a class has space. The admissions team will confirm the earliest possible start date during your application.",
    },
    {
      q: "How are fees paid?",
      a: "Fees are paid securely online through your SchoolPay Lite parent dashboard. You can view fee structures, pay by card or transfer, and download receipts at any time.",
    },
    {
      q: "What are your class sizes?",
      a: "We keep classes deliberately small so every student is seen. Our current student-to-teacher ratio is published on this page — ask admissions for the exact size of the class you're applying for.",
    },
    {
      q: "Can we visit the campus before applying?",
      a: "Absolutely. Call or message our admissions office to book a tour — we'd love to show you our classrooms, facilities and students at work.",
    },
  ];

  return (
    <section id="faq" className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:py-24">
      <div className="text-center">
        <p
          className="text-xs font-semibold uppercase tracking-[0.18em]"
          style={{ color: "var(--school-primary)" }}
        >
          FAQ
        </p>
        <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          Questions, answered
        </h2>
      </div>

      <Accordion type="single" collapsible className="mt-10 space-y-3">
        {faqs.map((f, i) => (
          <AccordionItem
            key={f.q}
            value={`faq-${i}`}
            className="rounded-2xl border border-border bg-card px-5 shadow-soft data-[state=open]:border-transparent"
          >
            <AccordionTrigger className="py-4 text-left text-[15px] font-semibold text-foreground hover:no-underline">
              {f.q}
            </AccordionTrigger>
            <AccordionContent className="pb-4 text-sm leading-relaxed text-muted-foreground">
              {f.a}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}

export function ContactSection({ data }: { data: SchoolSiteData }) {
  const rows = [
    { icon: MapPin, label: "Address", value: data.address },
    { icon: Phone, label: "Phone", value: data.phone || "Call our admissions office" },
    { icon: Clock, label: "Office hours", value: "Mon – Fri, 8:00 AM – 4:00 PM" },
  ].filter((r) => r.value);

  return (
    <section id="contact" className="border-t border-border/60 bg-card/50">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
        <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
          <div>
            <p
              className="text-xs font-semibold uppercase tracking-[0.18em]"
              style={{ color: "var(--school-primary)" }}
            >
              Contact
            </p>
            <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              Talk to our admissions team
            </h2>
            <p className="mt-4 max-w-md text-base leading-relaxed text-muted-foreground">
              Whether you're ready to apply or just exploring, our team is happy
              to help — by phone, email or a campus visit.
            </p>
            <Link
              to="/parent-signup"
              className="mt-8 inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-white shadow-soft transition-transform hover:-translate-y-0.5"
              style={{ background: "var(--school-primary)" }}
            >
              Apply online instead
              <ArrowRight className="size-4" />
            </Link>
          </div>

          <div className="rounded-3xl border border-border bg-card p-6 shadow-soft sm:p-8">
            <ul className="divide-y divide-border/60">
              {rows.map((r) => (
                <li key={r.label} className="flex items-start gap-4 py-4 first:pt-0 last:pb-0">
                  <span
                    className="grid size-10 shrink-0 place-items-center rounded-xl"
                    style={{ background: "color-mix(in srgb, var(--school-primary) 12%, white)", color: "var(--school-primary)" }}
                  >
                    <r.icon className="size-4.5" />
                  </span>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {r.label}
                    </p>
                    <p className="mt-0.5 text-sm font-medium text-foreground">{r.value}</p>
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-5 flex items-center gap-2 text-xs text-muted-foreground">
              <Mail className="size-3.5" />
              Applications are reviewed within 3 working days.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

export function SiteFooter({ data }: { data: SchoolSiteData }) {
  return (
    <footer className="border-t border-border/60 bg-background">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-2.5">
          {data.logoUrl ? (
            <img src={data.logoUrl} alt="" className="size-9 rounded-xl object-contain" />
          ) : (
            <span
              className="grid size-9 place-items-center rounded-xl text-white"
              style={{ background: "var(--school-primary)" }}
            >
              <GraduationCap className="size-5" />
            </span>
          )}
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.14em] text-foreground">
              {data.displayName}
            </p>
            <p className="text-xs text-muted-foreground">{data.tagline}</p>
          </div>
        </div>

        <nav className="flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-muted-foreground">
          <a href="#philosophy" className="hover:text-foreground">Philosophy</a>
          <a href="#academics" className="hover:text-foreground">Academics</a>
          <a href="#campus-life" className="hover:text-foreground">Campus Life</a>
          <a href="#admissions" className="hover:text-foreground">Admissions</a>
          <a href="#faq" className="hover:text-foreground">FAQ</a>
          <a href="#contact" className="hover:text-foreground">Contact</a>
        </nav>
      </div>
      {/* Attribution is plan-gated: free/small plans always show it;
          Medium/Large/Custom may hide it via show_powered_by in settings.
          Resolved server-side via planAllowsWhiteLabel() in buildSchoolSiteData. */}
      <div className="border-t border-border/60 py-4 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} {data.displayName}
        {data.showPoweredBy && (
          <>
            {" · Powered by "}
            <Link to="/" className="font-medium text-foreground underline underline-offset-2">
              SchoolPay Lite
            </Link>
          </>
        )}
      </div>
    </footer>
  );
}
