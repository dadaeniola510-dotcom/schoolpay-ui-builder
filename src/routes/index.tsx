import { createFileRoute } from "@tanstack/react-router";

import { AIAssistantFeature } from "@/components/home/AIAssistantFeature";
import { FAQ } from "@/components/home/FAQ";
import { Features } from "@/components/home/Features";
import { FinanceFeature } from "@/components/home/FinanceFeature";
import { FinalCTA } from "@/components/home/FinalCTA";
import { Hero } from "@/components/home/Hero";
import { HowItWorks } from "@/components/home/HowItWorks";
import { Pricing } from "@/components/home/Pricing";
import { Roles } from "@/components/home/Roles";
import { Security } from "@/components/home/Security";
import { PublicShell } from "@/components/layout/PublicShell";

export const Route = createFileRoute("/")({
  head: () => ({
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
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "SchoolPay Lite — School Management Platform" },
      {
        name: "twitter:description",
        content:
          "Fees, payments, attendance, exams, report cards and AI study tools for Nigerian schools. Free trial, no credit card required.",
      },
    ],
  }),
  component: Home,
});

function Home() {
  return (
    <PublicShell>
      <Hero />
      <HowItWorks />
      <Features />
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
