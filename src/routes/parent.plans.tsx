import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Bell, Info, PiggyBank } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { useParent } from "@/components/parent/context";
import {
  EmptyState,
  Reveal,
  SectionHeading,
  StatusPill,
} from "@/components/parent/primitives";
import { formatNaira, savingsGoal } from "@/lib/parent-mock";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/parent/plans")({
  head: () => ({
    meta: [
      { title: "Payment Plans — SchoolPay Lite Parent" },
      {
        name: "description",
        content:
          "Split school fees into weekly, biweekly or monthly installments with reminders — no money held upfront.",
      },
      { property: "og:title", content: "Payment Plans — SchoolPay Lite Parent" },
      {
        property: "og:description",
        content:
          "Split school fees into weekly, biweekly or monthly installments with reminders — no money held upfront.",
      },
    ],
  }),
  component: PlansPage,
});

const frequencies = ["Weekly", "Biweekly", "Monthly"] as const;

function PlansPage() {
  const { activeChild: child, paidFor } = useParent();
  const outstanding = Math.max(0, child.fees.termTotal - paidFor(child));
  const plan = child.plan;
  const paidCount = plan?.installments.filter((i) => i.status === "Paid").length ?? 0;
  const total = plan?.installments.length ?? 0;

  const [frequency, setFrequency] = useState<(typeof frequencies)[number]>("Monthly");
  const [amount, setAmount] = useState(String(Math.round(outstanding / 4) || 0));
  const [savingsOn, setSavingsOn] = useState(false);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-8">
      <section className="flex items-start gap-3 rounded-2xl border border-brass/40 bg-brass/10 p-4">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-brass" />
        <p className="text-sm text-navy">
          Payment plans are <strong>non-custodial</strong>. SchoolPay Lite never holds your money —
          we only remind you when an installment is due, and each installment is its own live
          payment to the school at that moment.
        </p>
      </section>

      {plan?.active && total > 0 ? (
        <Reveal>
          <section className="space-y-4">
            <SectionHeading
              title="Active plan"
              subtitle={`${plan.frequency} · ${formatNaira(plan.perInstallment)} per installment`}
              action={<StatusPill label={`${paidCount} of ${total} installments paid`} tone="gold" />}
            />
            <div className="rounded-2xl border border-slate/15 bg-white p-5 card-elevate">
              <Progress value={(paidCount / total) * 100} className="h-2 bg-parchment" />
              <ul className="mt-5 divide-y divide-slate/12">
                {plan.installments.map((i, index) => (
                  <li key={i.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-navy">
                        Installment {index + 1}
                      </p>
                      <p className="truncate font-mono text-xs text-slate">Due {i.due}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="font-mono text-sm text-navy">{formatNaira(i.amount)}</span>
                      <StatusPill
                        label={i.status}
                        tone={i.status === "Paid" ? "good" : i.status === "Due soon" ? "warn" : "neutral"}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </Reveal>
      ) : (
        <Reveal>
          <EmptyState
            title="No payment plan yet"
            body="Choose an amount and how often you want to be reminded. You can change or cancel it any time."
          />
        </Reveal>
      )}

      <Reveal delay={80}>
        <section className="space-y-4">
          <SectionHeading
            title={plan?.active ? "Change the schedule" : "Set up an installment schedule"}
            subtitle={`Outstanding balance: ${formatNaira(outstanding)}`}
          />
          <div className="space-y-5 rounded-2xl border border-slate/15 bg-white p-5 card-elevate">
            <div className="space-y-2">
              <Label htmlFor="plan-amount" className="text-navy">
                Amount per installment
              </Label>
              <Input
                id="plan-amount"
                inputMode="numeric"
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ""))}
                className="h-12 border-slate/30 bg-parchment font-mono text-lg text-navy"
              />
            </div>

            <div className="space-y-2">
              <span className="block text-sm font-medium text-navy">Frequency</span>
              <div className="grid grid-cols-3 gap-2">
                {frequencies.map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFrequency(f)}
                    className={cn(
                      "rounded-xl border px-3 py-2.5 text-sm transition-colors",
                      frequency === f
                        ? "border-navy bg-navy text-parchment"
                        : "border-slate/25 bg-parchment text-slate",
                    )}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <p className="text-sm text-slate">
              That's about{" "}
              <span className="font-mono text-navy">
                {Number(amount) > 0 ? Math.ceil(outstanding / Number(amount)) : 0}
              </span>{" "}
              {frequency.toLowerCase()} reminders to clear {formatNaira(outstanding)}.
            </p>

            <Button className="h-12 w-full rounded-xl bg-brass text-navy hover:bg-brass/90 sm:w-auto sm:px-8">
              Save reminder schedule
            </Button>
          </div>
        </section>
      </Reveal>

      <Reveal delay={120}>
        <section className="rounded-2xl border border-slate/15 bg-white p-5 card-elevate">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
            <div className="min-w-0">
              <p className="flex items-center gap-2 font-display text-lg text-navy">
                <PiggyBank className="h-5 w-5 shrink-0 text-emerald" /> Save for next term
              </p>
              <p className="mt-1 text-sm text-slate">
                {savingsGoal.label} — target{" "}
                <span className="font-mono text-navy">{formatNaira(savingsGoal.target)}</span>. We
                nudge you on the {savingsGoal.reminderDay} to set aside{" "}
                <span className="font-mono text-navy">{formatNaira(savingsGoal.suggested)}</span>.
                Reminder only — no money is collected or held.
              </p>
            </div>
            <Switch checked={savingsOn} onCheckedChange={setSavingsOn} className="shrink-0" />
          </div>
          {savingsOn ? (
            <p className="mt-4 flex items-center gap-2 rounded-xl bg-emerald/10 px-3 py-2 text-sm text-emerald">
              <Bell className="h-4 w-4 shrink-0" /> Reminders on — first nudge on the{" "}
              {savingsGoal.reminderDay}.
            </p>
          ) : null}
        </section>
      </Reveal>
    </div>
  );
}
