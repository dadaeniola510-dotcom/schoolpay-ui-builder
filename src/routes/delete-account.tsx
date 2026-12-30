import { createFileRoute, Link } from "@tanstack/react-router";

import { PublicShell } from "@/components/layout/PublicShell";

export const Route = createFileRoute("/delete-account")({
  head: () => ({
    meta: [
      { title: "Delete Your Account — SchoolPay Lite" },
      {
        name: "description",
        content:
          "How to delete your SchoolPay Lite account and personal data, what is removed, what the school keeps, and how long it takes.",
      },
      { property: "og:title", content: "Delete Your Account — SchoolPay Lite" },
    ],
  }),
  component: DeleteAccountPage,
});

function DeleteAccountPage() {
  return (
    <PublicShell>
      <div className="mx-auto w-full max-w-3xl px-5 py-16 sm:px-8">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          Delete your account
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">
          This page explains how to delete your SchoolPay Lite account. You do not need to be signed in to read it.
        </p>

        <div className="mt-10 space-y-8 text-[15px] leading-relaxed text-foreground/90">
          <section>
            <h2 className="font-display text-xl font-semibold tracking-tight text-foreground">
              Option 1 &mdash; Delete it yourself in the app
            </h2>
            <ol className="mt-4 list-decimal space-y-1.5 pl-6">
              <li>Sign in to SchoolPay Lite.</li>
              <li>Open <strong>Settings</strong> from your dashboard menu (owners, principals, finance staff, teachers, parents and students all have one).</li>
              <li>Choose <strong>Delete my account</strong> and confirm.</li>
            </ol>
            <p className="mt-3">Your login is removed straight away and you are signed out.</p>
          </section>

          <section>
            <h2 className="font-display text-xl font-semibold tracking-tight text-foreground">
              Option 2 &mdash; Ask us to delete it
            </h2>
            <p className="mt-3">
              If you cannot sign in, email{" "}
              <a className="text-brass underline underline-offset-2" href="mailto:founder@schoolpaylite.com.ng?subject=Account%20deletion%20request">
                founder@schoolpaylite.com.ng
              </a>{" "}
              with the subject &ldquo;Account deletion request&rdquo;. Please include the email address or Student ID
              on the account and the name of your school so we can verify it is you. We will complete the request
              within 30 days.
            </p>
          </section>

          <section>
            <h2 className="font-display text-xl font-semibold tracking-tight text-foreground">What is deleted</h2>
            <ul className="mt-3 list-disc space-y-1.5 pl-6">
              <li>Your sign-in (email, password and Student ID login).</li>
              <li>Your personal profile details used for signing in.</li>
              <li>AI Study Assistant chat history linked to your account.</li>
            </ul>
          </section>

          <section>
            <h2 className="font-display text-xl font-semibold tracking-tight text-foreground">What the school keeps</h2>
            <p className="mt-3">
              Pupil records (such as attendance, scores, report cards) and payment and fee records belong to the
              school, which is the data controller. They are kept by the school, and by us on the school&rsquo;s
              behalf, because they may be needed for school administration and for financial or legal record-keeping.
              Parents who want a child&rsquo;s school record corrected or removed should ask the school, or email us
              and we will pass the request to the school. The only owner of a school cannot delete their account
              until another owner or a successor is arranged &mdash; contact us for help.
            </p>
          </section>

          <p>
            See also our <Link to="/privacy" className="text-brass underline underline-offset-2">Privacy Policy</Link>{" "}
            and <Link to="/terms" className="text-brass underline underline-offset-2">Terms of Service</Link>.
          </p>
        </div>
      </div>
    </PublicShell>
  );
}
