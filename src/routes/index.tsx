import { createFileRoute } from "@tanstack/react-router";

import { Features } from "@/components/home/Features";
import { Hero } from "@/components/home/Hero";
import { Positioning } from "@/components/home/Positioning";
import { Pricing } from "@/components/home/Pricing";
import { ProblemSolution } from "@/components/home/ProblemSolution";
import { Trust } from "@/components/home/Trust";
import { PublicShell } from "@/components/layout/PublicShell";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SchoolPay Lite — Verified School Fee Payments in Nigeria" },
      {
        name: "description",
        content:
          "SchoolPay Lite helps Nigerian private schools collect fees, send reminders, track attendance and publish report cards — with verified schools and transparent naira pricing.",
      },
      { property: "og:title", content: "SchoolPay Lite — Verified School Fee Payments in Nigeria" },
      {
        property: "og:description",
        content:
          "Fee collection, reminders, attendance, report cards and payment plans for Nigerian private schools. Verified schools, transparent naira pricing.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

function Home() {
  return (
    <PublicShell>
      <Hero />
      <ProblemSolution />
      <Positioning />
      <Features />
      <Trust />
      <Pricing />
    </PublicShell>
  );
}
