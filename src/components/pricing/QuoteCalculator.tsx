import { useState } from "react";

import {
  FOUNDING_DISCOUNT_PERCENT,
  FOUNDING_SCHOOL_LIMIT,
  AI_PREMIUM_YEARLY,
  INCLUDED_SUPPORT_MONTHS,
  buildQuote,
  formatNaira,
} from "@/lib/pricing";

export const QUOTE_FEATURES = [
  "Fee collection with Paystack, reminders and payment plans",
  "Attendance, scores, report cards and CBT exams",
  "Homework, notes, past questions and timetables",
  "Parent, teacher, finance, principal and student portals",
  "AI Study Assistant (free models)",
  "Your own school website and branding",
  `${INCLUDED_SUPPORT_MONTHS} months of hosting, updates and support`,
];

function Row({ label, value, tone, hint }: { label: string; value: string; tone?: "good" | "total"; hint?: string }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 py-2 ${tone === "total" ? "border-t border-border pt-3 font-semibold" : ""}`}>
      <dt className="text-sm text-foreground">
        {label}
        {hint ? <span className="block text-xs font-normal text-muted-foreground">{hint}</span> : null}
      </dt>
      <dd className={`numeric shrink-0 text-sm ${tone === "good" ? "text-emerald" : ""} ${tone === "total" ? "text-base" : "font-medium"}`}>{value}</dd>
    </div>
  );
}

/** Shows exactly what a school pays. `pupils` makes it controlled (e.g. from the sign-up form). */
export function QuoteCalculator({ pupils: controlled, className }: { pupils?: number; className?: string }) {
  const [typed, setTyped] = useState("");
  const [ai, setAi] = useState(false);
  const pupils = controlled ?? (Number(typed) || 0);
  const q = pupils >= 1 ? buildQuote({ pupils, premiumAi: ai }) : null;

  return (
    <div className={className}>
      {controlled === undefined ? (
        <div>
          <label htmlFor="quote-pupils" className="block text-sm font-medium">How many pupils does your school have?</label>
          <input
            id="quote-pupils"
            inputMode="numeric"
            value={typed}
            onChange={(e) => setTyped(e.target.value.replace(/[^\d]/g, "").slice(0, 5))}
            placeholder="e.g. 320"
            className="mt-1.5 h-11 w-full rounded-xl border border-border bg-background px-3.5 text-base"
          />
        </div>
      ) : null}

      <label className="mt-4 flex items-start gap-2.5 text-sm">
        <input type="checkbox" checked={ai} onChange={(e) => setAi(e.target.checked)} className="mt-1 size-4" />
        <span>
          Add <strong>Premium AI</strong> (faster, higher-quality AI models) for {formatNaira(AI_PREMIUM_YEARLY)} a year
          <span className="block text-xs text-muted-foreground">Optional. The AI assistant already works on free models without it.</span>
        </span>
      </label>

      {!q ? (
        <p className="mt-5 rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
          Enter your pupil count to see your price.
        </p>
      ) : (
        <div className="mt-5 space-y-5">
          <section>
            <h4 className="text-xs font-medium tracking-[0.14em] text-muted-foreground uppercase">Year 1: pay once</h4>
            <dl className="mt-1">
              <Row label="School licence (one-time)" value={formatNaira(q.licence)} hint="Every feature, for any school size" />
              {q.founding ? (
                <Row
                  label={`Founding school offer: ${FOUNDING_DISCOUNT_PERCENT}% off`}
                  value={`−${formatNaira(q.foundingDiscount)}`}
                  tone="good"
                  hint={`For our first ${FOUNDING_SCHOOL_LIMIT} schools, price locked for life`}
                />
              ) : null}
              <Row label={`Hosting, backups, updates and support (${INCLUDED_SUPPORT_MONTHS} months)`} value="Included" tone="good" />
              {q.aiPremium ? <Row label="Premium AI (1 year)" value={formatNaira(q.aiPremium)} /> : null}
              <Row label="Total for year 1" value={formatNaira(q.yearOneTotal)} tone="total" />
            </dl>
          </section>

          <section>
            <h4 className="text-xs font-medium tracking-[0.14em] text-muted-foreground uppercase">
              From year 2: {q.tier.name} school ({q.tier.pupils.toLowerCase()})
            </h4>
            <dl className="mt-1">
              {q.management.lines.map((l) => (
                <Row key={l.key} label={l.label} value={formatNaira(l.amount)} hint={l.detail} />
              ))}
              {q.aiPremium ? <Row label="Premium AI" value={formatNaira(q.aiPremium)} /> : null}
              <Row label="Per year" value={`${formatNaira(q.yearTwoTotal)}${q.tier.name === "Large" ? "+" : ""}`} tone="total" />
            </dl>
            {q.tier.name === "Large" ? <p className="mt-1 text-xs text-muted-foreground">Schools over 1,000 pupils are confirmed individually.</p> : null}
          </section>

          <section>
            <h4 className="text-xs font-medium tracking-[0.14em] text-muted-foreground uppercase">Only if you use it</h4>
            <dl className="mt-1">
              <Row label="SMS to parents" value="₦10 a message" hint="Paid from credits you top up. 50 free credits to start. In-app notices and email are free." />
            </dl>
          </section>

          <ul className="space-y-1.5 border-t border-border pt-4 text-sm text-muted-foreground">
            {QUOTE_FEATURES.map((f) => (
              <li key={f} className="flex gap-2.5"><span className="mt-2 h-px w-3.5 shrink-0 bg-brass/70" aria-hidden="true" />{f}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
