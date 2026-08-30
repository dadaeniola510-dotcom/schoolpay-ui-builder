import { createFileRoute } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/staff-login")({
  head: () => ({
    meta: [
      { title: "Staff Sign In — SchoolPay Lite" },
      {
        name: "description",
        content: "Internal sign-in for SchoolPay Lite platform staff.",
      },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Staff Sign In — SchoolPay Lite" },
      { property: "og:description", content: "Internal sign-in for SchoolPay Lite platform staff." },
    ],
  }),
  component: StaffLogin,
});

function StaffLogin() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-secondary px-5 py-16">
      <div className="animate-load-in w-full max-w-sm rounded-xl border border-border bg-card p-8">
        <p className="text-xs font-medium uppercase tracking-wide text-slate">
          SchoolPay Lite — Staff
        </p>
        <h1 className="mt-4 text-lg font-semibold text-ink-navy">Staff Sign In</h1>

        <form
          className="mt-6 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="staff-email" className="text-xs text-slate">
              Email
            </Label>
            <Input id="staff-email" type="email" autoComplete="username" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="staff-password" className="text-xs text-slate">
              Password
            </Label>
            <Input id="staff-password" type="password" autoComplete="current-password" />
          </div>
          <Button
            type="submit"
            className="w-full bg-ink-navy text-primary-foreground hover:bg-ink-navy/90"
          >
            Sign In
          </Button>
        </form>
      </div>
    </div>
  );
}
