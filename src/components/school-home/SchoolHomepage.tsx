/**
 * Aurelia Academy — reusable per-school homepage template.
 *
 * The structure is identical for every school; only the values in
 * `SchoolSiteData` (name, tagline, colour, photos, contact, stats) vary.
 * The school's primary colour drives every accent via the `--school-primary`
 * CSS variable set on the root element below.
 */
import { useState, useEffect, type CSSProperties } from "react";
import { Link } from "@tanstack/react-router";
import { GraduationCap, Sparkles, Menu, ArrowRight } from "lucide-react";

import type { SchoolSiteData } from "@/lib/school-homepage";
import { AuthDialog } from "./AuthDialog";
import {
  PhilosophySection,
  AcademicsSection,
  CampusLifeSection,
  AdmissionsSection,
} from "./sections";
import { FaqSection, ContactSection, SiteFooter } from "./engagement";

const NAV_LINKS = [
  { label: "Philosophy", href: "#philosophy" },
  { label: "Academics", href: "#academics" },
  { label: "Campus Life", href: "#campus-life" },
  { label: "Admissions", href: "#admissions" },
  { label: "FAQ", href: "#faq" },
  { label: "Contact", href: "#contact" },
];

function SchoolMark({ data, size = "md" }: { data: SchoolSiteData; size?: "md" | "lg" }) {
  const cls = size === "lg" ? "size-11" : "size-9";
  if (data.logoUrl) {
    return (
      <img
        src={data.logoUrl}
        alt={`${data.displayName} logo`}
        className={`${cls} rounded-xl object-contain`}
      />
    );
  }
  return (
    <span
      className={`${cls} grid place-items-center rounded-xl text-white`}
      style={{ background: "var(--school-primary)" }}
    >
      <GraduationCap className={size === "lg" ? "size-6" : "size-5"} />
    </span>
  );
}

function SiteNav({ data, onSignIn }: { data: SchoolSiteData; onSignIn: () => void }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/85 backdrop-blur-md">
      {/* Pill-shaped admissions announcement bar */}
      <div className="px-4 pt-3">
        <div
          className="mx-auto flex max-w-3xl items-center justify-center gap-2 rounded-full px-4 py-1.5 text-center"
          style={{ background: "color-mix(in srgb, var(--school-primary) 12%, white)" }}
        >
          <span
            className="inline-block size-1.5 shrink-0 rounded-full"
            style={{ background: "var(--school-primary)" }}
          />
          <p className="text-xs font-medium text-foreground sm:text-[13px]">
            Admissions open for the 2026/27 session —{" "}
            <Link
              to="/parent-signup"
              className="font-semibold underline underline-offset-2"
              style={{ color: "var(--school-primary)" }}
            >
              Apply today
            </Link>
          </p>
        </div>
      </div>

      <nav className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link
          to="/s/$schoolSlug"
          params={{ schoolSlug: data.slug }}
          className="flex items-center gap-2.5"
        >
          <SchoolMark data={data} />
          <span className="text-sm font-bold uppercase tracking-[0.14em] text-foreground sm:text-base">
            {data.displayName}
          </span>
        </Link>

        <div className="hidden items-center gap-6 lg:flex">
          {NAV_LINKS.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              {l.label}
            </a>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onSignIn}
            className="rounded-full px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
          >
            Sign in
          </button>
          <Link
            to="/parent-signup"
            className="hidden rounded-full px-4 py-2 text-sm font-semibold text-white shadow-soft transition-transform hover:-translate-y-0.5 sm:inline-flex"
            style={{ background: "var(--school-primary)" }}
          >
            Sign up
          </Link>
          <button
            className="rounded-full p-2 text-foreground hover:bg-secondary lg:hidden"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label="Toggle menu"
          >
            <Menu className="size-5" />
          </button>
        </div>
      </nav>

      {mobileOpen ? (
        <div className="border-t border-border/60 bg-background px-4 py-3 lg:hidden">
          <div className="flex flex-col gap-1">
            {NAV_LINKS.map((l) => (
              <a
                key={l.href}
                href={l.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-foreground hover:bg-secondary"
              >
                {l.label}
              </a>
            ))}
            <Link
              to="/parent-signup"
              className="mt-2 rounded-full px-4 py-2 text-center text-sm font-semibold text-white"
              style={{ background: "var(--school-primary)" }}
            >
              Sign up
            </Link>
          </div>
        </div>
      ) : null}
    </header>
  );
}

function Hero({ data, onSignIn }: { data: SchoolSiteData; onSignIn: () => void }) {
  return (
    <section className="relative overflow-hidden">
      {/* soft brand-tinted backdrop */}
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 -z-10 h-[480px]"
        style={{
          background:
            "radial-gradient(60% 60% at 75% 20%, color-mix(in srgb, var(--school-primary) 14%, transparent), transparent)",
        }}
      />

      <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:py-24">
        <div>
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"
            style={{
              background: "color-mix(in srgb, var(--school-primary) 12%, white)",
              color: "var(--school-primary)",
            }}
          >
            <Sparkles className="size-3.5" />
            Now enrolling for 2026/27
          </span>
          <h1 className="mt-5 font-display text-4xl font-semibold leading-[1.08] tracking-tight text-foreground sm:text-5xl lg:text-6xl">
            {data.tagline}
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            {data.displayName} is a learning community where curiosity is cultivated, character is
            built, and every student is prepared to go beyond the syllabus.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              to="/parent-signup"
              className="inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-white shadow-soft transition-transform hover:-translate-y-0.5"
              style={{ background: "var(--school-primary)" }}
            >
              Apply to {data.displayName}
              <ArrowRight className="size-4" />
            </Link>
            <a
              href="#admissions"
              className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-6 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-secondary"
            >
              Start your journey
            </a>
          </div>

          <p className="mt-6 text-sm text-muted-foreground">
            Already have an account?{" "}
            <button
              onClick={onSignIn}
              className="font-semibold underline underline-offset-2"
              style={{ color: "var(--school-primary)" }}
            >
              Sign in
            </button>
          </p>
        </div>

        {/* Orb + photo card visual */}
        <div className="relative mx-auto w-full max-w-md lg:max-w-none">
          <div
            aria-hidden
            className="absolute -right-10 -top-12 size-64 rounded-full opacity-25 blur-3xl"
            style={{ background: "var(--school-primary)" }}
          />
          <div
            aria-hidden
            className="absolute -left-8 top-8 size-40 rounded-full opacity-15 blur-2xl"
            style={{ background: "var(--school-primary)" }}
          />

          <div className="relative overflow-hidden rounded-3xl border border-border shadow-soft">
            <img
              src={data.heroImageUrl}
              alt={`${data.displayName} campus`}
              className="aspect-[4/3] w-full object-cover"
            />
          </div>

          {/* floating card */}
          <div className="absolute -bottom-5 left-4 flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 shadow-soft sm:left-8">
            <span
              className="grid size-10 place-items-center rounded-xl text-white"
              style={{ background: "var(--school-primary)" }}
            >
              <GraduationCap className="size-5" />
            </span>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Admissions · 2026/27
              </p>
              <p className="text-sm font-bold text-foreground">{data.displayName}</p>
            </div>
            <span
              className="ml-1 inline-block size-2 rounded-full bg-emerald-500"
              aria-label="Applications open"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

function StatsBand({ data }: { data: SchoolSiteData }) {
  const stats = [
    { value: data.statYears, label: "Years of excellence" },
    { value: data.statStudents, label: "Pupils enrolled" },
    { value: data.statRatio, label: "Student : teacher ratio" },
  ];
  return (
    <section className="border-y border-border/60 bg-card/50">
      <div className="mx-auto grid max-w-6xl grid-cols-3 divide-x divide-border/60 px-4 sm:px-6">
        {stats.map((s) => (
          <div key={s.label} className="px-3 py-8 text-center sm:px-6">
            <p
              className="font-display text-3xl font-semibold sm:text-4xl"
              style={{ color: "var(--school-primary)" }}
            >
              {s.value}
            </p>
            <p className="mt-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground sm:text-xs">
              {s.label}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

export function SchoolHomepage({ data }: { data: SchoolSiteData }) {
  const [signInOpen, setSignInOpen] = useState(false);

  // Inject the school's favicon (same source of truth as dashboards).
  useEffect(() => {
    if (!data.faviconUrl) return;
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"][data-school]');
    if (!link) {
      link = document.createElement("link");
      link.rel = "icon";
      link.setAttribute("data-school", "1");
      document.head.appendChild(link);
    }
    link.href = data.faviconUrl;
  }, [data.faviconUrl]);

  return (
    <div
      className="min-h-screen bg-background font-sans text-foreground"
      style={
        {
          "--school-primary": data.primaryColor,
          "--school-secondary": data.secondaryColor,
          "--school-accent": data.accentColor,
          "--school-bg": data.backgroundColor,
          "--school-text": data.textColor,
        } as CSSProperties
      }
    >
      <SiteNav data={data} onSignIn={() => setSignInOpen(true)} />
      <main>
        <Hero data={data} onSignIn={() => setSignInOpen(true)} />
        <StatsBand data={data} />
        <PhilosophySection />
        <AcademicsSection />
        <CampusLifeSection data={data} />
        <AdmissionsSection data={data} />
        <FaqSection />
        <ContactSection data={data} />
      </main>
      {data.motto ? (
        <div className="border-t border-border/60 bg-card/50 px-4 py-6 text-center">
          <p className="font-display text-lg font-medium italic text-muted-foreground">
            "{data.motto}"
          </p>
        </div>
      ) : null}
      <SiteFooter data={data} />
      <AuthDialog open={signInOpen} onOpenChange={setSignInOpen} schoolName={data.displayName} />
    </div>
  );
}
