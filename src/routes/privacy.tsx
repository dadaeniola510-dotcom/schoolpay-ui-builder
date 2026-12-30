import { createFileRoute, Link } from "@tanstack/react-router";

import { PublicShell } from "@/components/layout/PublicShell";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — SchoolPay Lite" },
      {
        name: "description",
        content:
          "How SchoolPay Lite collects, uses, and protects pupil records, payment information, and contact data for Nigerian schools.",
      },
      { property: "og:title", content: "Privacy Policy — SchoolPay Lite" },
      {
        property: "og:description",
        content:
          "How SchoolPay Lite collects, uses, and protects pupil records, payment information, and contact data for Nigerian schools.",
      },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <PublicShell>
      <div className="mx-auto w-full max-w-3xl px-5 py-16 sm:px-8">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          Privacy Policy
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Last updated: 14 September 2026
        </p>

        <div className="mt-10 space-y-8 text-[15px] leading-relaxed text-foreground/90">
          <p>
            SchoolPay Lite (&ldquo;we&rdquo;, &ldquo;us&rdquo;, &ldquo;our&rdquo;) is a
            school management platform operated by Avenix Labs, providing fee
            management, academic tools, computer-based testing, and AI study
            assistance to private schools in Nigeria. This policy explains what
            personal data we collect, why we collect it, and the rights you have
            over that data.
          </p>

          {/* ── Data we collect ── */}
          <section>
            <h2 className="mt-10 font-display text-xl font-semibold tracking-tight text-foreground">
              1. Data We Collect
            </h2>
            <h3 className="mt-4 text-base font-semibold text-foreground">Pupil records</h3>
            <p className="mt-1">
              Schools create pupil profiles containing: full name, admission number,
              class and campus assignment, date of birth, gender, photograph (if
              uploaded by the school), guardian/parent name and contact details
              (phone number, email address), and academic records including
              attendance, examination scores, homework assignments, and report
              cards. Pupil data is entered and maintained by authorised school
              staff (owners, principals, teachers, and finance staff).
            </p>
            <h3 className="mt-4 text-base font-semibold text-foreground">Payment information</h3>
            <p className="mt-1">
              Fee structures, invoices, payment records, and transaction
              references. When a parent or guardian pays via Paystack, the payment
              is processed entirely on Paystack&rsquo;s secure infrastructure &mdash;
              we never receive or store card numbers, bank account details, or PINs.
              We store only the payment amount, Paystack transaction reference,
              payment status, and the date the payment was confirmed.
            </p>
            <h3 className="mt-4 text-base font-semibold text-foreground">Account and contact data</h3>
            <p className="mt-1">
              School owner, staff, student, and parent accounts include: email
              address, name, role within the school, and phone number. We also
              collect correspondence sent through the platform&rsquo;s in-app
              communication channels (email, SMS, WhatsApp) when schools use those
              features.
            </p>
            <h3 className="mt-4 text-base font-semibold text-foreground">Usage data</h3>
            <p className="mt-1">
              We log basic technical data (IP address, browser type, timestamps) for
              security, audit trails, and troubleshooting. Server-side audit events
              record who performed privileged actions (fee approvals, payment
              reversals, exam overrides) for accountability.
            </p>
          </section>

          {/* ── How data is used ── */}
          <section>
            <h2 className="mt-10 font-display text-xl font-semibold tracking-tight text-foreground">
              2. How We Use Your Data
            </h2>
            <ul className="mt-4 space-y-1.5">
              <li>
                <strong>Fee management:</strong> to generate invoices, record
                payments, track outstanding balances, and manage fee credits and
                overpayments.
              </li>
              <li>
                <strong>Academic management:</strong> to record attendance, create
                and grade computer-based exams, assign homework, and generate
                report cards.
              </li>
              <li>
                <strong>AI Study Assistant:</strong> a student&rsquo;s class notes,
                homework, and subject context are sent to our AI model provider
                (see &ldquo;AI model provider&rdquo; below) solely to generate study
                assistance responses. If a student switches on &ldquo;web
                research&rdquo;, their question is also sent to a web search
                provider.
              </li>
              <li>
                <strong>School communication:</strong> to send fee reminders,
                homework notifications, and announcements to parents and guardians
                via email, SMS, or WhatsApp (when configured by the school).
              </li>
              <li>
                <strong>Platform administration:</strong> to manage subscriptions,
                verify payments, prevent fraud, and maintain audit trails.
              </li>
            </ul>
            <p className="mt-4">
              We do not sell, rent, or share personal data with third parties for
              marketing purposes. Data is shared only with the service providers
              listed in Section 4 below, and only to the extent necessary to
              operate the platform.
            </p>
          </section>

          {/* ── Children's data ── */}
          <section>
            <h2 className="mt-10 font-display text-xl font-semibold tracking-tight text-foreground">
              3. Children&rsquo;s Data &amp; Parental Rights
            </h2>
            <p>
              SchoolPay Lite processes personal data of pupils who are minors. Pupil
              records are entered and managed by the school, and students sign in
              with credentials provided by their school. Students may also type
              questions into the AI Study Assistant; those messages are stored as
              chat history and processed by the providers described in section 4.
              SchoolPay Lite is a school-administered service and is not directed
              at children using it independently of their school.
            </p>
            <p className="mt-4">
              Parents and legal guardians have the following rights regarding their
              child&rsquo;s data:
            </p>
            <ul className="mt-4 space-y-1.5">
              <li>
                <strong>Access:</strong> request a copy of the personal data we hold
                about your child.
              </li>
              <li>
                <strong>Correction:</strong> ask the school to correct inaccurate
                pupil records (name, class, contact details). The school is the
                data controller for pupil records; we process them on the
                school&rsquo;s instructions.
              </li>
              <li>
                <strong>Deletion:</strong> request that your child&rsquo;s data be
                removed when it is no longer needed (e.g., after the pupil leaves
                the school). Deletion requests must be made through the school, as
                the school controls the pupil record.
              </li>
              <li>
                <strong>Withdrawal of consent:</strong> withdraw consent for your
                child&rsquo;s data to be processed for the AI Study Assistant. Tell
                the school, or email us at founder@schoolpaylite.com.ng, and we will
                switch the AI Study Assistant off for your child.
              </li>
            </ul>
            <p className="mt-4">
              To exercise any of these rights, contact your school administrator
              first. If you need to escalate a concern, contact us directly at
              founder@schoolpaylite.com.ng.
            </p>
          </section>

          {/* ── Third-party providers ── */}
          <section>
            <h2 className="mt-10 font-display text-xl font-semibold tracking-tight text-foreground">
              4. Third-Party Service Providers
            </h2>
            <h3 className="mt-4 text-base font-semibold text-foreground">Paystack (payment processing)</h3>
            <p className="mt-1">
              Paystack processes all card and bank payments on SchoolPay Lite. When
              you make a payment, you are redirected to Paystack&rsquo;s secure
              checkout page. Paystack handles the transaction and sends us a
              confirmation with the payment reference and amount. We never see or
              store your card number, CVV, or bank PIN. Paystack is PCI DSS
              compliant and is regulated by the Central Bank of Nigeria. See
              Paystack&rsquo;s privacy policy at{" "}
              <a
                href="https://paystack.com/privacy"
                target="_blank"
                rel="noreferrer noopener"
                className="text-brass underline underline-offset-2 hover:text-brass/80"
              >
                paystack.com/privacy
              </a>
              .
            </p>
            <h3 className="mt-4 text-base font-semibold text-foreground">Supabase (database &amp; authentication)</h3>
            <p className="mt-1">
              User accounts, authentication, and all application data are stored on
              Supabase (a PostgreSQL-based platform). Data is protected by
              row-level security policies that enforce school isolation &mdash; a
              user from one school cannot access another school&rsquo;s data. See{" "}
              <a
                href="https://supabase.com/privacy"
                target="_blank"
                rel="noreferrer noopener"
                className="text-brass underline underline-offset-2 hover:text-brass/80"
              >
                supabase.com/privacy
              </a>
              .
            </p>
            <h3 className="mt-4 text-base font-semibold text-foreground">AI model provider (AI Study Assistant)</h3>
            <p className="mt-1">
              When a student uses the AI Study Assistant, their question, the
              recent conversation, their first name, school name, class, and
              relevant notes or homework from their own school are sent to our AI
              model provider (Dahl inference, running the DeepSeek language model)
              to generate a response. The API key is stored server-side and never
              exposed to the browser. Students&rsquo; chat history is saved in our
              database so they can revisit it. Because this provider is a
              third party, we ask that students avoid typing sensitive personal
              information such as passwords, phone numbers or home addresses into
              the assistant.
            </p>
            <h3 className="mt-4 text-base font-semibold text-foreground">Web search (optional, AI Study Assistant)</h3>
            <p className="mt-1">
              If a student turns on web research, the text of their question is sent
              to Tavily, a web-search service, to find sources. Tavily does not
              receive the student&rsquo;s name or school.
            </p>
            <h3 className="mt-4 text-base font-semibold text-foreground">Email delivery (Resend)</h3>
            <p className="mt-1">
              Staff invitations, verification and notification emails are sent
              through Resend, which receives the recipient&rsquo;s email address and
              the message content. Replies to our platform address may also be
              received and forwarded through Resend.
            </p>
            <h3 className="mt-4 text-base font-semibold text-foreground">Hosting (Vercel)</h3>
            <p className="mt-1">
              The application is hosted on Vercel, which processes technical request
              data such as IP addresses and request logs in order to serve the site.
            </p>
            <h3 className="mt-4 text-base font-semibold text-foreground">International data transfers</h3>
            <p className="mt-1">
              Our database, hosting and AI providers operate servers outside
              Nigeria. By using SchoolPay Lite, schools and users understand that
              their data may be processed in other countries, and we only use
              providers that apply appropriate security protections.
            </p>
            <h3 className="mt-4 text-base font-semibold text-foreground">Communication providers</h3>
            <p className="mt-1">
              When a school configures email, SMS, or WhatsApp communication, those
              services (e.g., SMTP providers, SMS gateways, the Meta WhatsApp Business API)
              receive message content and recipient contact details for the sole
              purpose of delivering the message.
            </p>
          </section>

          {/* ── Data retention ── */}
          <section>
            <h2 className="mt-10 font-display text-xl font-semibold tracking-tight text-foreground">
              5. Data Retention
            </h2>
            <ul className="mt-4 space-y-1.5">
              <li>
                <strong>Active school accounts:</strong> all data is retained for
                as long as the school has an active subscription.
              </li>
              <li>
                <strong>Suspended accounts:</strong> if a school&rsquo;s
                subscription is suspended (after the trial and grace period), data
                is preserved &mdash; it is not deleted. The school can restore
                access by resuming payment.
              </li>
              <li>
                <strong>Account closure:</strong> when a school closes its account
                or requests data deletion, we will remove all pupil records,
                payment history, and associated data within 30 days, except where
                retention is required by Nigerian law or for legitimate financial
                audit purposes.
              </li>
              <li>
                <strong>Audit logs:</strong> security and financial audit events
                are retained for a minimum of 24 months for accountability and
                fraud prevention.
              </li>
              <li>
                <strong>AI conversation history:</strong> AI Study Assistant
                conversations are stored per-student and can be deleted by the
                student at any time from their dashboard.
              </li>
            </ul>
          </section>

          {/* ── Security ── */}
          <section>
            <h2 className="mt-10 font-display text-xl font-semibold tracking-tight text-foreground">
              6. Data Security
            </h2>
            <p>
              We implement industry-standard security measures to protect your
              data:
            </p>
            <ul className="mt-4 space-y-1.5">
              <li>
                <strong>Row-level security (RLS):</strong> every database table
                uses RLS policies to enforce school isolation. A user from School A
                cannot query School B&rsquo;s data, even with direct database
                access.
              </li>
              <li>
                <strong>Server-side authorization:</strong> all privileged actions
                (fee approvals, payment reversals, exam management) are verified
                server-side against the user&rsquo;s role and school membership.
              </li>
              <li>
                <strong>Encrypted transmission:</strong> all traffic uses HTTPS /
                TLS encryption.
              </li>
              <li>
                <strong>Secrets isolation:</strong> payment and database
                credentials are stored server-side only and are never embedded in
                the browser application bundle.
              </li>
              <li>
                <strong>Content Security Policy:</strong> strict CSP headers
                prevent data exfiltration and unauthorised script execution.
              </li>
            </ul>
            <p className="mt-4">
              No system is perfectly secure. If we become aware of a data breach
              affecting your personal data, we will notify affected schools and
              users without undue delay in accordance with applicable Nigerian law.
            </p>
          </section>

          {/* ── Your rights ── */}
          <section>
            <h2 className="mt-10 font-display text-xl font-semibold tracking-tight text-foreground">
              7. Your Rights
            </h2>
            <p>
              Under the Nigeria Data Protection Act 2023 and the Nigeria Data
              Protection Regulation (NDPR), you have the right to:
            </p>
            <ul className="mt-4 space-y-1.5">
              <li>Be informed about how your data is collected and used</li>
              <li>Access the personal data we hold about you</li>
              <li>Rectify inaccurate or incomplete data</li>
              <li>Request deletion of your data (subject to legal retention)</li>
              <li>Object to or restrict certain processing of your data</li>
              <li>Lodge a complaint with the Nigeria Data Protection Commission</li>
            </ul>
          </section>

          {/* ── Contact ── */}
          <section>
            <h2 className="mt-10 font-display text-xl font-semibold tracking-tight text-foreground">
              8. Contact Us
            </h2>
            <p>
              For any privacy-related questions, data requests, or to report a
              privacy concern:
            </p>
            <div className="mt-3 rounded-xl border border-border bg-card p-5">
              <p className="font-medium text-foreground">Avenix Labs</p>
              <p className="mt-1 text-sm text-muted-foreground">SchoolPay Lite Privacy Enquiries</p>
              <p className="mt-2 text-sm">
                Email:{" "}
                <a
                  href="mailto:founder@schoolpaylite.com.ng"
                  className="text-brass underline underline-offset-2 hover:text-brass/80"
                >
                  founder@schoolpaylite.com.ng
                </a>
              </p>
              <p className="text-sm text-muted-foreground">
                If that address does not reply, write to avenixlabsadmin@gmail.com.
              </p>
              <p className="text-sm">
                Phone:{" "}
                <a
                  href="tel:+2347061477231"
                  className="numeric text-brass underline underline-offset-2 hover:text-brass/80"
                >
                  07061477231
                </a>
              </p>
              <p className="text-sm">
                WhatsApp:{" "}
                <a
                  href="https://wa.me/2347061477231"
                  target="_blank"
                  rel="noreferrer noopener"
                  className="text-brass underline underline-offset-2 hover:text-brass/80"
                >
                  +234 706 147 7231
                </a>
              </p>
            </div>
            <p className="mt-4 text-sm text-muted-foreground">
              We aim to respond to all privacy requests within 7 working days.
            </p>
          </section>

          {/* ── Changes ── */}
          <section>
            <h2 className="mt-10 font-display text-xl font-semibold tracking-tight text-foreground">
              9. Changes to This Policy
            </h2>
            <p>
              We may update this policy from time to time. Changes will be posted on
              this page with an updated revision date. Schools will be notified of
              material changes via email.
            </p>
          </section>

          <div className="mt-12 border-t border-border pt-6">
            <Link
              to="/"
              className="text-sm text-brass underline underline-offset-2 hover:text-brass/80"
            >
              &larr; Back to homepage
            </Link>
          </div>
        </div>
      </div>
    </PublicShell>
  );
}
