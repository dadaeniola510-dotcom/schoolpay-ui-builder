import { createFileRoute } from "@tanstack/react-router";
import { Lock, Globe } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, Pill } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";

export const Route = createFileRoute("/principal/custom-domain")({
  head: () => ({
    meta: [
      { title: "Custom Domain — SchoolPay Lite" },
      { name: "description", content: "Unlock a custom domain for your school's parent portal after three paying months." },
      { property: "og:title", content: "Custom Domain — SchoolPay Lite" },
      { property: "og:description", content: "Unlock a custom domain for your school's parent portal after three paying months." },
    ],
  }),
  component: CustomDomainPage,
});

const PAYING_MONTHS = 1;
const REQUIRED_MONTHS = 3;

function CustomDomainPage() {
  const progressPct = (PAYING_MONTHS / REQUIRED_MONTHS) * 100;

  return (
    <div>
      <PageHeader
        title="Custom Domain"
        description="Give parents a branded link like fees.yourschool.ng instead of the default SchoolPay Lite address."
      />

      <SectionCard
        title="This feature is locked"
        description="It unlocks automatically once your school has completed three paying months. This is intentional — not a bug."
        actions={<Pill tone="gold">Locked</Pill>}
      >
        <div className="rounded-xl border border-hairline bg-secondary/40 p-5">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <div className="rounded-full bg-gold-soft p-2.5">
                <Lock className="size-4 text-gold" />
              </div>
              <div>
                <div className="font-display text-[17px] font-semibold">₦10,000 setup + ₦5,000/month</div>
                <p className="mt-1 max-w-md text-sm text-muted-foreground">
                  Custom domains unlock after 3 consecutive paying months, so we can confirm billing stability before
                  pointing a domain at your portal.
                </p>
              </div>
            </div>
            <Button disabled className="shrink-0">Contact us</Button>
          </div>

          <div className="mt-5 space-y-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Paying months completed</span>
              <span className="numeric">{PAYING_MONTHS} of {REQUIRED_MONTHS}</span>
            </div>
            <Progress value={progressPct} />
          </div>
        </div>

        <div className="relative mt-6">
          <div className="pointer-events-none select-none rounded-xl border border-hairline p-5 opacity-50 blur-[1.5px]">
            <div className="mb-4 flex items-center gap-2">
              <Globe className="size-4 text-muted-foreground" />
              <span className="text-sm font-medium">Domain settings</span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Custom domain</Label>
                <Input placeholder="fees.brighthorizon.ng" disabled />
              </div>
              <div className="space-y-1.5">
                <Label>DNS verification</Label>
                <Input placeholder="CNAME record" disabled />
              </div>
            </div>
            <Button className="mt-4" disabled>Verify and activate</Button>
          </div>
          <div className="absolute inset-0 flex items-center justify-center">
            <Pill tone="slate" className="bg-card shadow-card">Preview — unlocks after month 3</Pill>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
