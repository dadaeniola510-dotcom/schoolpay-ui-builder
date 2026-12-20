import { createFileRoute, notFound } from "@tanstack/react-router";

import { AIAssistantFeature } from "@/components/home/AIAssistantFeature";
import { FAQ } from "@/components/home/FAQ";
import { Features } from "@/components/home/Features";
import { FinanceFeature } from "@/components/home/FinanceFeature";
import { FinalCTA } from "@/components/home/FinalCTA";
import { Hero } from "@/components/home/Hero";
import { HowItWorks } from "@/components/home/HowItWorks";
import { PhotoBreak } from "@/components/home/PhotoBreak";
import { Pricing } from "@/components/home/Pricing";
import { Roles } from "@/components/home/Roles";
import { Security } from "@/components/home/Security";
import { PublicShell } from "@/components/layout/PublicShell";
import { SchoolPageView } from "@/components/school-home/SchoolPageView";
import { getSubdomainSchoolServer, type GetSubdomainSchoolResult } from "@/lib/homepage.server";
import { buildSchoolSiteData } from "@/lib/school-homepage";
import { getSchoolPublicUrl, canonicalUrl } from "@/lib/url";

export const Route = createFileRoute("/")({
  loader: async (): Promise<GetSubdomainSchoolResult> => {
    const result = await getSubdomainSchoolServer();
    // Invalid subdomain (slug extracted but no matching school) → 404.
    if (result.subdomain && !result.result.ok) throw notFound();
    return result;
  },
  head: ({ loaderData }) => {
    // School subdomain homepage — school-specific SEO.
    if (loaderData?.subdomain && loaderData.result.ok) {
      const data = buildSchoolSiteData(loaderData.result.school, loaderData.result.settings);
      const url = getSchoolPublicUrl(data.slug);
      const description =
        data.tagline || `${data.displayName} — admissions, academics and campus life.`;
      return {
        meta: [
          { title: `${data.displayName} — Admissions & Campus Life` },
          { name: "description", content: description },
          { property: "og:title", content: data.displayName },
          { property: "og:description", content: description },
          { property: "og:type", content: "website" },
          { property: "og:url", content: url },
        ],
        links: [
          { rel: "canonical", href: url },
          ...(data.faviconUrl ? [{ rel: "icon", href: data.faviconUrl }] : []),
        ],
      };
    }
    // Platform homepage.
    const platformCanonical = canonicalUrl("/");
    return {
      meta: [
        {
          title: "SchoolPay Lite — School Management Platform for Nigerian Schools",
        },
        {
          name: "description",
          content:
            "SchoolPay Lite helps Nigerian schools manage fees, payments, attendance, exams, report cards, homework, parent communication and AI study assistance — all in one secure platform. Free trial, no credit card required.",
        },
        {
          property: "og:title",
          content: "SchoolPay Lite — School Management Platform for Nigerian Schools",
        },
        {
          property: "og:description",
          content:
            "Everything your school needs in one place: fee collection via Paystack, exams & CBT, report cards, attendance, homework, parent communication and AI study tools. Built for Nigerian schools.",
        },
        { property: "og:type", content: "website" },
        { property: "og:url", content: platformCanonical },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: "SchoolPay Lite — School Management Platform" },
        {
          name: "twitter:description",
          content:
            "Fees, payments, attendance, exams, report cards and AI study tools for Nigerian schools. Free trial, no credit card required.",
        },
      ],
      links: [
        { rel: "canonical", href: platformCanonical },
      ],
    };
  },
  component: Home,
});

function Home() {
  const loaderData = Route.useLoaderData();

  // School subdomain — render the school homepage at "/" (no URL change).
  if (loaderData?.subdomain && loaderData.result.ok) {
    const data = buildSchoolSiteData(loaderData.result.school, loaderData.result.settings);
    return <SchoolPageView page="home" data={data} />;
  }

  // Platform homepage.
  return (
    <PublicShell>
      <Hero />
      <HowItWorks />
      <PhotoBreak
        src="https://images.unsplash.com/photo-1744809482817-9a9d4fc280af?auto=format&fit=crop&w=1200&q=80"
        alt="A teacher instructing students in a classroom in Accra, Ghana"
        heading="Built for the classroom"
        caption="From attendance to results — everything your teachers need, in one place."
      />
      <Features />
      <PhotoBreak
        src="https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=1200&q=80"
        alt="Students in a classroom with their teacher presenting"
        heading="Fees without the chasing"
        caption="Parents pay online or declare transfers — finance staff approve in seconds."
      />
      <FinanceFeature />
      <AIAssistantFeature />
      <Roles />
      <Security />
      <Pricing />
      <FAQ />
      <FinalCTA />
    </PublicShell>
  );
}
