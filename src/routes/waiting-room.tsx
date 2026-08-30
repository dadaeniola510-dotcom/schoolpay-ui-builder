import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";

import { VerifiedBadge } from "@/components/brand/VerifiedBadgeSuperAdmin";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/superadmin/shared";
import { cn } from "@/lib/utils";

/**
 * NOTE (not user-visible):
 * This same route is what a returning Owner lands on when they sign in while their
 * school is still pending or was rejected. There is no separate status-lookup page —
 * the login redirect points here until the school is approved, at which point the
 * Owner dashboard takes over.
 */

export const Route = createFileRoute("/waiting-room")({
  head: () => ({
    meta: [
      { title: "Registration Status — SchoolPay Lite" },
      {
        name: "description",
        content:
          "Your school's SchoolPay Lite registration status: pending review, not approved, or approved and ready to go.",
      },
      { property: "og:title", content: "Registration Status — SchoolPay Lite" },
      {
        property: "og:description",
        content: "Track where your school registration stands while we verify your documents.",
      },
    ],
  }),
  component: WaitingRoom,
});

type State = "pending" | "rejected" | "approved";

function WaitingRoom() {
  // Preview-only switcher — not a real user-facing control.
  const [state, setState] = useState<State>("pending");

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-parchment px-5 py-16">
      <div className="animate-load-in w-full max-w-lg rounded-2xl border border-border bg-card px-8 py-12 text-center shadow-card sm:px-12">
        <div className="flex justify-center">
          <VerifiedBadge size={72} animateCheck={state === "approved"} />
        </div>

        <div className="mt-7 flex items-center justify-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-ink-navy font-display text-sm font-semibold text-primary-foreground">
            BH
          </div>
          <p className="font-display text-base font-semibold text-foreground">
            Bright Horizon Academy
          </p>
        </div>

        {state === "pending" && (
          <div key="pending" className="animate-load-in">
            <h1 className="mt-6 font-display text-2xl font-semibold text-foreground">
              Your registration is under review
            </h1>
            <div className="mt-4 flex justify-center">
              <Chip tone="gold">Pending</Chip>
            </div>
            <p className="mx-auto mt-6 max-w-sm text-sm leading-relaxed text-muted-foreground">
              We're checking your CAC and State MOE documents. One of our team will call the
              number on your application to confirm a few details. Most reviews finish within
              two working days — you'll get an email the moment a decision is made.
            </p>
            <a
              href="mailto:support@schoolpay.ng"
              className="mt-8 inline-block text-sm text-muted-foreground underline underline-offset-4 transition-colors hover:text-foreground"
            >
              Questions? Contact support
            </a>
          </div>
        )}

        {state === "rejected" && (
          <div key="rejected" className="animate-load-in">
            <h1 className="mt-6 font-display text-2xl font-semibold text-foreground">
              Registration not approved
            </h1>
            <div className="mt-4 flex justify-center">
              <Chip tone="slate">Not Approved</Chip>
            </div>
            <p className="mx-auto mt-6 max-w-sm text-sm leading-relaxed text-muted-foreground">
              We couldn't verify your school with the documents provided. You're welcome to
              reapply once you have the missing paperwork.
            </p>
            <div className="mt-6 rounded-xl border border-border bg-parchment px-5 py-4 text-left">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Reason given
              </p>
              <p className="mt-1.5 text-sm text-foreground">
                The State MOE approval letter was not attached, and the CAC number could not be
                matched to the school name on file.
              </p>
            </div>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Button className="bg-ink-navy text-primary-foreground hover:bg-ink-navy/90">
                Reapply
              </Button>
              <Button variant="outline">Contact support</Button>
            </div>
          </div>
        )}

        {state === "approved" && (
          <div key="approved" className="animate-load-in">
            <h1 className="mt-6 font-display text-2xl font-semibold text-foreground">
              You're approved!
            </h1>
            <div className="mt-4 flex justify-center">
              <Chip tone="emerald">
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5">
                  <path
                    d="M5 12.5 L10 17.5 L19 7"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="animate-check-draw"
                  />
                </svg>
                Approved
              </Chip>
            </div>
            <p className="mx-auto mt-6 max-w-sm text-sm leading-relaxed text-muted-foreground">
              Bright Horizon Academy is verified and live on SchoolPay Lite. Your dashboard is
              ready — add your classes, then start collecting fees.
            </p>
            <Button className="mt-8 bg-brass-gold px-6 text-accent-foreground hover:bg-brass-gold/90">
              Go to Dashboard
            </Button>
          </div>
        )}
      </div>

      {/* Preview-only state switcher — remove when wiring real status. */}
      <div className="mt-8 flex items-center gap-2 rounded-full border border-border bg-card p-1">
        {(["pending", "rejected", "approved"] as State[]).map((s) => (
          <button
            key={s}
            onClick={() => setState(s)}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-xs capitalize transition-colors",
              state === s ? "bg-ink-navy text-primary-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}
