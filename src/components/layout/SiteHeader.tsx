import { Link } from "@tanstack/react-router";

import { VerifiedBadge } from "@/components/brand/VerifiedBadgeHome";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-6 px-5 sm:px-8">
        <Link to="/" className="flex items-center gap-3 rounded-lg" aria-label="SchoolPay Lite home">
          <VerifiedBadge size={32} title="" />
          <span className="font-display text-base font-semibold tracking-tight whitespace-nowrap text-foreground sm:text-lg">
            SchoolPay <span className="text-muted-foreground">Lite</span>
          </span>
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-7 text-sm text-muted-foreground md:flex">
          <a href="#how-it-works" className="transition-colors hover:text-foreground">How it works</a>
          <a href="#features" className="transition-colors hover:text-foreground">Features</a>
          <a href="#trust" className="transition-colors hover:text-foreground">Verification</a>
          <a href="#pricing" className="transition-colors hover:text-foreground">Pricing</a>
        </nav>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <Link
            to="/login"
            className="inline-flex items-center rounded-xl border border-border bg-card px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-secondary sm:px-4 sm:text-sm"
          >
            Sign in
          </Link>
          <Link
            to="/register-school"
            className="inline-flex items-center rounded-xl bg-primary px-3 py-2 text-xs font-medium sm:px-4 sm:text-sm text-primary-foreground shadow-soft transition-transform hover:-translate-y-0.5"
          >
            Register your school
          </Link>
        </div>

      </div>
    </header>
  );
}

export default SiteHeader;
