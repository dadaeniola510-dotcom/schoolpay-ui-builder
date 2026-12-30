import { BACKUP_EMAIL, SUPPORT_EMAIL } from "@/lib/contact";
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";

import { VerifiedBadge } from "@/components/brand/VerifiedBadgeHome";

const WHATSAPP = "https://wa.me/2347061477231";

export function SiteFooter() {
  const [year, setYear] = useState<number | null>(null);
  useEffect(() => setYear(new Date().getFullYear()), []);

  return (
    <footer className="border-t border-border/70 bg-card">
      <div className="mx-auto w-full max-w-6xl px-5 py-14 sm:px-8">
        <div className="grid gap-10 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
          {/* Brand */}
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <VerifiedBadge size={32} title="" />
              <span className="font-display text-lg font-semibold tracking-tight text-foreground">
                SchoolPay <span className="text-muted-foreground">Lite</span>
              </span>
            </div>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted-foreground">
              The all-in-one school management platform for Nigerian schools — fees,
              attendance, exams, communication and AI study tools.
            </p>
          </div>

          {/* Product */}
          <nav aria-label="Product" className="min-w-0">
            <h2 className="text-xs font-medium tracking-[0.16em] text-muted-foreground uppercase">
              Product
            </h2>
            <ul className="mt-4 space-y-3 text-sm">
              <li>
                <Link to="/features" className="text-foreground transition-colors hover:text-brass">
                  Features
                </Link>
              </li>
              <li>
                <a href="#how-it-works" className="text-foreground transition-colors hover:text-brass">
                  How it works
                </a>
              </li>
              <li>
                <a href="#pricing" className="text-foreground transition-colors hover:text-brass">
                  Pricing
                </a>
              </li>
              <li>
                <a href="#faq" className="text-foreground transition-colors hover:text-brass">
                  FAQ
                </a>
              </li>
            </ul>
          </nav>

          {/* Account */}
          <nav aria-label="Account" className="min-w-0">
            <h2 className="text-xs font-medium tracking-[0.16em] text-muted-foreground uppercase">
              Account
            </h2>
            <ul className="mt-4 space-y-3 text-sm">
              <li>
                <Link to="/login" className="text-foreground transition-colors hover:text-brass">
                  Login
                </Link>
              </li>
              <li>
                <Link to="/register-school" className="text-foreground transition-colors hover:text-brass">
                  Start Free Trial
                </Link>
              </li>
              <li>
                <Link to="/staff-login" className="text-foreground transition-colors hover:text-brass">
                  Platform admin login
                </Link>
              </li>
            </ul>
          </nav>

          {/* Contact */}
          <div className="min-w-0">
            <h2 className="text-xs font-medium tracking-[0.16em] text-muted-foreground uppercase">
              Contact
            </h2>
            <ul className="mt-4 space-y-3 text-sm">
              <li>
                <a
                  href={`mailto:${SUPPORT_EMAIL}`}
                  className="break-all text-foreground transition-colors hover:text-brass"
                >
                  {SUPPORT_EMAIL}
                </a>
                <p className="mt-1 text-xs text-muted-foreground">
                  No reply? Try{" "}
                  <a href={`mailto:${BACKUP_EMAIL}`} className="break-all underline underline-offset-2 hover:text-brass">
                    {BACKUP_EMAIL}
                  </a>
                </p>
              </li>
              <li>
                <a href="tel:+2347061477231" className="numeric text-foreground transition-colors hover:text-brass">
                  07061477231
                </a>
              </li>
              <li>
                <a
                  href={WHATSAPP}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-2 rounded-lg border border-emerald/40 bg-emerald-soft/50 px-3 py-1.5 text-emerald transition-colors hover:bg-emerald-soft"
                >
                  <span className="size-1.5 rounded-full bg-emerald" aria-hidden="true" />
                  WhatsApp support
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-border/70 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="numeric text-xs text-muted-foreground">
            &copy; {year ?? new Date().getFullYear()} SchoolPay Lite · Avenix Labs
          </p>
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            <Link to="/privacy" className="transition-colors hover:text-brass">
              Privacy
            </Link>
            <Link to="/terms" className="transition-colors hover:text-brass">
              Terms
            </Link>
            <Link to="/delete-account" className="transition-colors hover:text-brass">
              Delete account
            </Link>
            <span>schoolpaylite.com.ng</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

export default SiteFooter;
