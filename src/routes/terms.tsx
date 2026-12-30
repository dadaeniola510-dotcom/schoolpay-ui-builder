import { createFileRoute, Link } from "@tanstack/react-router";

import { PublicShell } from "@/components/layout/PublicShell";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Service — SchoolPay Lite" },
      {
        name: "description",
        content:
          "The terms and conditions governing use of SchoolPay Lite by Nigerian schools, staff, students, and parents.",
      },
      { property: "og:title", content: "Terms of Service — SchoolPay Lite" },
      {
        property: "og:description",
        content:
          "The terms and conditions governing use of SchoolPay Lite by Nigerian schools, staff, students, and parents.",
      },
    ],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <PublicShell>
      <div className="mx-auto w-full max-w-3xl px-5 py-16 sm:px-8">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          Terms of Service
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Last updated: 14 September 2026
        </p>

        <div className="mt-10 space-y-8 text-[15px] leading-relaxed text-foreground/90">
          <p>
            These Terms of Service (&ldquo;Terms&rdquo;) govern your use of
            SchoolPay Lite (&ldquo;the Service&rdquo;), a school management
            platform operated by Avenix Labs (&ldquo;we&rdquo;, &ldquo;us&rdquo;,
            &ldquo;our&rdquo;). By creating an account or using the Service, you
            agree to these Terms. If you do not agree, you must not use the Service.
          </p>

          {/* ── Eligibility ── */}
          <section>
            <h2 className="mt-10 font-display text-xl font-semibold tracking-tight text-foreground">
              1. Eligibility &amp; Account Types
            </h2>
            <p>
              SchoolPay Lite is designed for private schools operating in Nigeria.
              The following account types are available:
            </p>
            <ul className="mt-4 space-y-1.5">
              <li>
                <strong>School Owner:</strong> registers the school, manages
                billing and subscription, and has full control over all school data
                and settings.
              </li>
              <li>
                <strong>Principal:</strong> manages academic and administrative
                operations. Fee access is controlled by the school owner.
              </li>
              <li>
                <strong>Finance Staff:</strong> manages fees, approves payments,
                and handles fee credits and reversions.
              </li>
              <li>
                <strong>Teacher:</strong> manages classes, homework, exams, and
                attendance for assigned subjects and classes.
              </li>
              <li>
                <strong>Student:</strong> views assignments, takes computer-based
                exams, and uses the AI Study Assistant.
              </li>
              <li>
                <strong>Parent/Guardian:</strong> views fee balances, makes
                payments, and monitors their child&rsquo;s academic progress.
              </li>
            </ul>
            <p className="mt-4">
              School owners must be at least 18 years old and authorised to
              represent the school. Student and parent accounts are created by the
              school. By creating a school account, the owner confirms they have
              authority to bind the school to these Terms.
            </p>
          </section>

          {/* ── Subscription & billing ── */}
          <section>
            <h2 className="mt-10 font-display text-xl font-semibold tracking-tight text-foreground">
              2. Licence &amp; Billing
            </h2>
            <h3 className="mt-4 text-base font-semibold text-foreground">Free trial</h3>
            <p className="mt-1">
              New schools receive a 14-day free trial with full access to the
              platform. No payment information is required during the trial. The
              trial begins on the day the school account is created.
            </p>
            <h3 className="mt-4 text-base font-semibold text-foreground">One-time licence</h3>
            <p className="mt-1">
              After the trial, schools buy a one-time licence to continue using
              the Service. The licence fee is a custom price worked out for each school from
              the details it submits, such as its pupil count, and is confirmed before any payment. The licence includes the
              first twelve months of hosting, updates and support.
            </p>
            <h3 className="mt-4 text-base font-semibold text-foreground">Annual management fee</h3>
            <p className="mt-1">
              From the second year, an annual management fee, set by the
              school&apos;s size (its pupil count), covers hosting, updates, support and
              the AI, SMS and WhatsApp services. If the fee is
              not paid, the school keeps its data and core features, but the AI
              assistant, SMS, WhatsApp and updates are paused until it is paid. We
              do not change the licence or management fee for an existing school
              without prior notice.
            </p>
            <h3 className="mt-4 text-base font-semibold text-foreground">Grace period &amp; paused access</h3>
            <p className="mt-1">
              If the licence is not bought by the end of the trial, the school has a
              7-day grace period during which the Service remains fully accessible.
              After that, access is paused &mdash; all data is preserved, and the
              school can restore full access at any time by buying its licence. We
              do not delete school data due to non-payment.
            </p>
            <h3 className="mt-4 text-base font-semibold text-foreground">Payments</h3>
            <p className="mt-1">
              Licence, management fee and school fee payments are processed by our payment provider. All
              payments are made in Nigerian Naira (&#8358;). Refunds, where
              applicable, are processed at Paystack&rsquo;s discretion according to
              their refund policy. Overpayments on school fees are recorded as fee
              credits that can be applied to future invoices.
            </p>
            <h3 className="mt-4 text-base font-semibold text-foreground">Price changes</h3>
            <p className="mt-1">
              We may adjust licence pricing for new schools at any time. Existing
              schools will be notified at least 30 days before any increase to the
              annual management fee takes effect. Founding School Program members
              keep their locked management fee.
            </p>
          </section>

          {/* ── Acceptable use ── */}
          <section>
            <h2 className="mt-10 font-display text-xl font-semibold tracking-tight text-foreground">
              3. Acceptable Use
            </h2>
            <p>You agree not to:</p>
            <ul className="mt-4 space-y-1.5">
              <li>
                Use the Service to process payments for illegal activities or in
                violation of Nigerian law.
              </li>
              <li>
                Attempt to access another school&rsquo;s data or circumvent the
                platform&rsquo;s role-based access controls.
              </li>
              <li>
                Upload content that is defamatory, obscene, or infringes on
                intellectual property rights.
              </li>
              <li>
                Share account credentials with unauthorised individuals or allow
                unauthorised access to the Service.
              </li>
              <li>
                Use the AI Study Assistant to generate content that is harmful,
                misleading, or inappropriate for an educational setting.
              </li>
              <li>
                Attempt to reverse-engineer, decompile, or otherwise extract the
                Service&rsquo;s source code or proprietary algorithms.
              </li>
            </ul>
          </section>

          {/* ── Data & privacy ── */}
          <section>
            <h2 className="mt-10 font-display text-xl font-semibold tracking-tight text-foreground">
              4. Data &amp; Privacy
            </h2>
            <p>
              The school is the data controller for all pupil records, parent
              contact details, and academic data entered into the Service. Avenix
              Labs is the data processor. We process data on the school&rsquo;s
              instructions in accordance with our{" "}
              <Link
                to="/privacy"
                className="text-brass underline underline-offset-2 hover:text-brass/80"
              >
                Privacy Policy
              </Link>
              .
            </p>
            <p className="mt-4">
              Schools are responsible for obtaining any necessary consents from
              parents and guardians before entering pupil data into the platform,
              including consent for the AI Study Assistant where applicable.
            </p>
          </section>

          {/* ── AI Study Assistant ── */}
          <section>
            <h2 className="mt-10 font-display text-xl font-semibold tracking-tight text-foreground">
              5. AI Study Assistant
            </h2>
            <p>
              The AI Study Assistant uses a third-party AI language model to provide
              study help to students (see our Privacy Policy for details). The assistant is designed to support learning &mdash; it is
              not a substitute for teacher instruction. AI-generated responses may
              contain errors; students should verify information with their
              teachers. A school that does not want its students to use the AI Study
              Assistant can ask us at founder@schoolpaylite.com.ng to switch it off
              for the school or for specific students.
            </p>
          </section>

          {/* ── CBT / Exams ── */}
          <section>
            <h2 className="mt-10 font-display text-xl font-semibold tracking-tight text-foreground">
              6. Computer-Based Testing (CBT)
            </h2>
            <p>
              Schools use the CBT module to create and administer exams. Exam
              questions, correct answers, and grading logic are stored
              server-side and are not exposed to students before submission. The
              Service enforces exam time limits and prevents access to exams
              outside of scheduled windows. Schools are responsible for ensuring
              exam content does not infringe third-party copyright.
            </p>
          </section>

          {/* ── Service availability ── */}
          <section>
            <h2 className="mt-10 font-display text-xl font-semibold tracking-tight text-foreground">
              7. Service Availability
            </h2>
            <p>
              We strive to maintain high availability but do not guarantee
              uninterrupted service. Scheduled maintenance is performed during
              low-usage hours. We are not liable for downtime caused by factors
              beyond our control, including but not limited to internet service
              provider outages, Paystack downtime, or Supabase infrastructure
              incidents.
            </p>
          </section>

          {/* ── Intellectual property ── */}
          <section>
            <h2 className="mt-10 font-display text-xl font-semibold tracking-tight text-foreground">
              8. Intellectual Property
            </h2>
            <p>
              The Service, including its design, code, branding, and features, is
              the property of Avenix Labs. Schools retain ownership of all data
              they enter into the platform (pupil records, fee structures, exam
              content, etc.). We do not claim ownership of school data.
            </p>
          </section>

          {/* ── Termination ── */}
          <section>
            <h2 className="mt-10 font-display text-xl font-semibold tracking-tight text-foreground">
              9. Account Termination
            </h2>
            <p>
              Schools may close their account at any time by contacting us. Upon
              termination, we will export and provide the school&rsquo;s data in a
              portable format upon request, then delete all data within 30 days
              (except where retention is required by law).
            </p>
            <p className="mt-4">
              We reserve the right to suspend or terminate accounts that violate
              these Terms, fail to buy a licence after the grace
              period, or pose a security risk to the platform or other users.
            </p>
          </section>

          {/* ── Limitation of liability ── */}
          <section>
            <h2 className="mt-10 font-display text-xl font-semibold tracking-tight text-foreground">
              10. Limitation of Liability
            </h2>
            <p>
              To the maximum extent permitted by Nigerian law, Avenix Labs shall
              not be liable for indirect, incidental, or consequential damages
              arising from the use of the Service, including loss of data, loss of
              revenue, or business interruption. Our total liability for any claim
              arising from the Service is limited to the total licence and management fees
              paid by the school in the 12 months preceding the claim.
            </p>
            <p className="mt-4">
              We are not responsible for the accuracy of pupil data entered by
              schools, the correctness of AI-generated study assistance, or the
              outcome of payment disputes between schools and parents (which are
              subject to Paystack&rsquo;s dispute resolution process).
            </p>
          </section>

          {/* ── Governing law ── */}
          <section>
            <h2 className="mt-10 font-display text-xl font-semibold tracking-tight text-foreground">
              11. Governing Law
            </h2>
            <p>
              These Terms are governed by the laws of the Federal Republic of
              Nigeria. Any disputes arising from these Terms or the use of the
              Service shall be resolved in the courts of Nigeria, unless
              alternative dispute resolution is mutually agreed.
            </p>
          </section>

          {/* ── Changes ── */}
          <section>
            <h2 className="mt-10 font-display text-xl font-semibold tracking-tight text-foreground">
              12. Changes to These Terms
            </h2>
            <p>
              We may update these Terms from time to time. Material changes will be
              notified to school owners via email at least 30 days before taking
              effect. Continued use of the Service after the effective date
              constitutes acceptance of the updated Terms.
            </p>
          </section>

          {/* ── Contact ── */}
          <section>
            <h2 className="mt-10 font-display text-xl font-semibold tracking-tight text-foreground">
              13. Contact
            </h2>
            <p>For questions about these Terms:</p>
            <div className="mt-3 rounded-xl border border-border bg-card p-5">
              <p className="font-medium text-foreground">Avenix Labs</p>
              <p className="mt-1 text-sm text-muted-foreground">SchoolPay Lite Terms Enquiries</p>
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
            </div>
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
