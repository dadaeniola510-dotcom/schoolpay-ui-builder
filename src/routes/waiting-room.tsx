import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";

import { VerifiedBadge } from "@/components/brand/VerifiedBadgeSuperAdmin";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/superadmin/shared";
import { useAuth } from "@/lib/auth-context";
import { useMySchool } from "@/lib/supabase-data";

/**
 * The Waiting Room. An Owner lands here after registering (or when signing in
 * while their school is still pending/rejected). Reads the live registration
 * status from the real Supabase schools table. When approved, a "Continue to
 * Dashboard" action routes to the Owner dashboard.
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

function WaitingRoom() {
  const navigate = useNavigate();
  const { session, loading: authLoading } = useAuth();
  const { data: school, loading: schoolLoading } = useMySchool();

  const loading = authLoading || schoolLoading;

  // No session / no school — send them to register.
  if (!loading && (!session || !school)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-parchment px-5 py-16 text-center">
        <p className="text-sm text-muted-foreground">No registration in progress.</p>
        <Button className="mt-5" onClick={() => navigate({ to: "/register-school" })}>
          Register your school
        </Button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-parchment">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const status = school!.status ?? "pending";
  const isFree = (school!.plan ?? "").toLowerCase() === "free";
  const initials = (school!.name ?? "")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-parchment px-5 py-16">
      <div className="animate-load-in w-full max-w-lg rounded-2xl border border-border bg-card px-8 py-12 text-center shadow-card sm:px-12">
        <div className="flex justify-center">
          <VerifiedBadge size={72} animateCheck={status === "active"} />
        </div>

        <div className="mt-7 flex items-center justify-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-ink-navy font-display text-sm font-semibold text-primary-foreground">
            {initials}
          </div>
          <p className="font-display text-base font-semibold text-foreground">{school!.name}</p>
        </div>

        {(status === "pending" || status === "trial") && (
          <div key="pending" className="animate-load-in">
            <h1 className="mt-6 font-display text-2xl font-semibold text-foreground">
              {status === "trial" ? "Provisionally approved" : "Your registration is under review"}
            </h1>
            <div className="mt-4 flex justify-center">
              <Chip tone={status === "trial" ? "emerald" : "gold"}>
                {status === "trial" ? "Provisional" : "Pending"}
              </Chip>
            </div>
            <p className="mx-auto mt-6 max-w-sm text-sm leading-relaxed text-muted-foreground">
              {isFree
                ? "You chose the Free tier, so no documents are required — we're just confirming your details before your school goes live."
                : "We're checking your CAC and State MOE documents. One of our team will call the number on your application to confirm a few details. Most reviews finish within two working days."}
            </p>
            <a
              href="mailto:support@schoolpay.ng"
              className="mt-8 inline-block text-sm text-muted-foreground underline underline-offset-4 transition-colors hover:text-foreground"
            >
              Questions? Contact support
            </a>
          </div>
        )}

        {status === "rejected" && (
          <div key="rejected" className="animate-load-in">
            <h1 className="mt-6 font-display text-2xl font-semibold text-foreground">
              Registration not approved
            </h1>
            <div className="mt-4 flex justify-center">
              <Chip tone="slate">Not Approved</Chip>
            </div>
            <p className="mx-auto mt-6 max-w-sm text-sm leading-relaxed text-muted-foreground">
              We couldn't verify your school with the details provided. You're welcome to reapply
              once you can address the reason below.
            </p>
            <div className="mt-6 rounded-xl border border-border bg-parchment px-5 py-4 text-left">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Reason given
              </p>
              <p className="mt-1.5 text-sm text-foreground">
                Your application did not meet our verification requirements. Please contact support
                for details.
              </p>
            </div>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Button
                className="bg-ink-navy text-primary-foreground hover:bg-ink-navy/90"
                onClick={() => navigate({ to: "/register-school" })}
              >
                Reapply
              </Button>
              <Button variant="outline" asChild>
                <a href="mailto:support@schoolpay.ng">Contact support</a>
              </Button>
            </div>
          </div>
        )}

        {status === "active" && (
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
              {school!.name} is verified and live on SchoolPay Lite. Your dashboard is ready — and
              your principal has been sent an invite to set up their account.
            </p>
            <Button
              className="mt-8 bg-brass-gold px-6 text-accent-foreground hover:bg-brass-gold/90"
              onClick={() => navigate({ to: "/dashboard/owner" })}
            >
              Continue to Dashboard
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
