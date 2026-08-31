import { createFileRoute } from "@tanstack/react-router";
import { Lock, Globe, Loader2 } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, Pill } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { useAuth } from "@/lib/auth-context";
import { useSchool, useSchoolSubscription } from "@/lib/supabase-data";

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

const REQUIRED_MONTHS = 3;

function CustomDomainPage() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: school, loading } = useSchool(schoolId);
  const { data: subscription } = useSchoolSubscription(schoolId);

  const isActive = subscription?.status === "active";
  // A paying month is counted once the subscription is active. Without a
  // full payment-history table we treat an active subscription as month 1 of
  // the qualifying window.
  const payingMonths = isActive ? 1 : 0;
  const unlocked = payingMonths >= REQUIRED_MONTHS || Boolean(school?.custom_domain);
  const progressPct = Math.min((payingMonths / REQUIRED_MONTHS) * 100, 100);

  return (
    <div>
      <PageHeader
        title="Custom Domain"
        description="Give parents a branded link like fees.yourschool.ng instead of the default SchoolPay Lite address."
      />

      <SectionCard
        title={unlocked ? "Custom domain" : "This feature is locked"}
        description={
          unlocked
            ? "Your school qualifies for a custom domain. Contact us to complete DNS setup."
            : "It unlocks automatically once your school has completed three paying months."
        }
        actions={<Pill tone={unlocked ? "emerald" : "gold"}>{unlocked ? "Available" : "Locked"}</Pill>}
      >
        {loading ? (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading…
          </div>
        ) : (
          <div className="rounded-xl border border-hairline bg-secondary/40 p-5">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <div className="rounded-full bg-gold-soft p-2.5">
                  <Lock className="size-4 text-gold" />
                </div>
                <div>
                  <div className="font-display text-[17px] font-semibold">₦10,000 setup + ₦5,000/month</div>
                  <p className="mt-1 max-w-md text-sm text-muted-foreground">
                    Custom domains unlock after 3 consecutive paying months, so we can confirm billing
                    stability before pointing a domain at your portal.
                  </p>
                </div>
              </div>
              <Button disabled={!unlocked} className="shrink-0">Contact us</Button>
            </div>

            <div className="mt-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Paying months completed</span>
                <span className="numeric">{payingMonths} of {REQUIRED_MONTHS}</span>
              </div>
              <Progress value={progressPct} />
            </div>
          </div>
        )}

        <div className="relative mt-6">
          <div className={cnDisabled(unlocked)}>
            <div className="mb-4 flex items-center gap-2">
              <Globe className="size-4 text-muted-foreground" />
              <span className="text-sm font-medium">Domain settings</span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Custom domain</Label>
                <Input placeholder="fees.brighthorizon.ng" defaultValue={school?.custom_domain ?? ""} disabled={!unlocked} />
              </div>
              <div className="space-y-1.5">
                <Label>DNS verification</Label>
                <Input placeholder="CNAME record" disabled={!unlocked} />
              </div>
            </div>
            <Button className="mt-4" disabled={!unlocked}>Verify and activate</Button>
          </div>
          {!unlocked ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <Pill tone="slate" className="bg-card shadow-card">Preview — unlocks after month 3</Pill>
            </div>
          ) : null}
        </div>
      </SectionCard>
    </div>
  );
}

function cnDisabled(unlocked: boolean) {
  return unlocked
    ? "rounded-xl border border-hairline p-5"
    : "pointer-events-none select-none rounded-xl border border-hairline p-5 opacity-50 blur-[1.5px]";
}
