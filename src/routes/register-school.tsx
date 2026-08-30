import { createFileRoute } from "@tanstack/react-router";

import { PublicShell } from "@/components/layout/PublicShell";
import { RegisterWizard } from "@/components/register/RegisterWizard";

export const Route = createFileRoute("/register-school")({
  head: () => ({
    meta: [
      { title: "Register your school — SchoolPay Lite" },
      {
        name: "description",
        content:
          "Register your Nigerian private school on SchoolPay Lite in four steps: school details, owner and principal contacts, CAC or State Ministry of Education verification, then review.",
      },
      { property: "og:title", content: "Register your school — SchoolPay Lite" },
      {
        property: "og:description",
        content: "Start school verification on SchoolPay Lite — reviewed by a Super Admin.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: RegisterSchool,
});

function RegisterSchool() {
  return (
    <PublicShell>
      <section className="mx-auto w-full max-w-3xl px-5 py-16 sm:px-8 sm:py-24">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          Register your school
        </h1>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">
          Four short steps. A Super Admin reviews your CAC certificate or State Ministry of
          Education approval before your school is marked verified.
        </p>
        <div className="mt-12">
          <RegisterWizard />
        </div>
      </section>
    </PublicShell>
  );
}
