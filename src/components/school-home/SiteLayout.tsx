/**
 * Shared frame for every page of a school's public website:
 * top contact bar, header with menu (slide-in drawer on phones), footer.
 * The school's colours are exposed as CSS variables for all pages.
 */
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { GraduationCap, Menu, X, Phone, Mail, MapPin, LogIn } from "lucide-react";

import type { SchoolSiteData } from "@/lib/school-homepage";
import { getSchoolPublicUrl } from "@/lib/url";

export type SitePage = "home" | "about" | "admission" | "contact" | "faq" | "portal";

export const SITE_NAV: { page: SitePage; label: string; path: string }[] = [
  { page: "home", label: "Home", path: "/" },
  { page: "about", label: "About us", path: "/about" },
  { page: "admission", label: "Admission", path: "/admission" },
  { page: "contact", label: "Contact us", path: "/contact" },
  { page: "faq", label: "FAQ", path: "/faq" },
];

/** Link inside the school site. On the school's own address it is a normal in-app link. */
export function SiteLink({
  path,
  base,
  className,
  style,
  children,
  onClick,
}: {
  path: string;
  base: string;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
  onClick?: () => void;
}) {
  if (base === "") {
    return (
      <Link to={path as any} className={className} style={style} onClick={onClick}>
        {children}
      </Link>
    );
  }
  return (
    <a href={`${base}${path === "/" ? "" : path}`} className={className} style={style} onClick={onClick}>
      {children}
    </a>
  );
}

export function SchoolMark({ data, size = 44 }: { data: SchoolSiteData; size?: number }) {
  if (data.logoUrl) {
    return (
      <img
        src={data.logoUrl}
        alt={`${data.displayName} logo`}
        style={{ height: size, width: size }}
        className="rounded-lg object-contain"
      />
    );
  }
  return (
    <span
      style={{ height: size, width: size, background: "var(--school-primary)" }}
      className="grid place-items-center rounded-lg text-white"
    >
      <GraduationCap style={{ height: size * 0.55, width: size * 0.55 }} />
    </span>
  );
}

export function SiteLayout({
  data,
  page,
  base = "",
  children,
}: {
  data: SchoolSiteData;
  page: SitePage;
  /** "" on the school's own address; absolute school URL when shown via /s/slug. */
  base?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);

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

  // Lock page scroll while the phone menu is open.
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const vars = {
    "--school-primary": data.primaryColor,
    "--school-secondary": data.secondaryColor,
    "--school-accent": data.accentColor,
  } as CSSProperties;

  return (
    <div className="min-h-screen bg-white font-sans text-foreground" style={vars}>
      {/* Top contact bar (desktop) */}
      <div className="hidden text-xs text-white md:block" style={{ background: "color-mix(in srgb, var(--school-primary) 45%, black)" }}>
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-2">
          <div className="flex items-center gap-5">
            {data.phone ? (
              <a href={`tel:${data.phone.replace(/\s+/g, "")}`} className="inline-flex items-center gap-1.5 hover:underline">
                <Phone className="size-3.5" /> {data.phone}
              </a>
            ) : null}
            {data.email ? (
              <a href={`mailto:${data.email}`} className="inline-flex items-center gap-1.5 hover:underline">
                <Mail className="size-3.5" /> {data.email}
              </a>
            ) : null}
          </div>
          <span className="opacity-90">{data.workingHours}</span>
        </div>
      </div>

      <header className="sticky top-0 z-40 border-b border-black/5 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <SiteLink path="/" base={base} className="flex min-w-0 items-center gap-3">
            <SchoolMark data={data} />
            <span className="truncate font-display text-base font-bold leading-tight text-foreground sm:text-lg">
              {data.displayName}
            </span>
          </SiteLink>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
            {SITE_NAV.map((n) => (
              <SiteLink
                key={n.page}
                path={n.path}
                base={base}
                className={`rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${
                  page === n.page ? "text-white" : "text-foreground/75 hover:bg-black/5 hover:text-foreground"
                }`}
                style={page === n.page ? { background: "var(--school-primary)" } : undefined}
              >
                {n.label}
              </SiteLink>
            ))}
            <SiteLink
              path="/portal"
              base={base}
              className="ml-2 inline-flex items-center gap-1.5 rounded-full border-2 px-4 py-1.5 text-sm font-semibold transition-colors hover:text-white"
              style={{ borderColor: "var(--school-primary)", color: page === "portal" ? "white" : "var(--school-primary)", background: page === "portal" ? "var(--school-primary)" : undefined }}
            >
              <LogIn className="size-4" /> Portal
            </SiteLink>
          </nav>

          <button
            className="grid size-11 place-items-center rounded-xl border border-black/10 text-foreground lg:hidden"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="size-5" />
          </button>
        </div>
      </header>

      {/* Phone menu drawer */}
      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <button className="absolute inset-0 bg-black/55" aria-label="Close menu" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-0 flex h-full w-[82%] max-w-sm flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-black/5 px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <SchoolMark data={data} size={36} />
                <span className="truncate text-sm font-bold">{data.displayName}</span>
              </div>
              <button className="grid size-10 place-items-center rounded-full hover:bg-black/5" onClick={() => setOpen(false)} aria-label="Close menu">
                <X className="size-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-3">
              {SITE_NAV.map((n) => (
                <SiteLink
                  key={n.page}
                  path={n.path}
                  base={base}
                  onClick={() => setOpen(false)}
                  className="flex items-center justify-between rounded-xl px-4 py-3.5 text-[15px] font-semibold uppercase tracking-wide"
                  style={page === n.page ? { background: "color-mix(in srgb, var(--school-primary) 12%, white)", color: "var(--school-primary)" } : undefined}
                >
                  {n.label}
                </SiteLink>
              ))}
            </nav>
            <div className="border-t border-black/5 p-4">
              <SiteLink
                path="/portal"
                base={base}
                onClick={() => setOpen(false)}
                className="flex items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-semibold text-white"
                style={{ background: "var(--school-primary)" }}
              >
                <LogIn className="size-4" /> Portal sign in
              </SiteLink>
            </div>
          </div>
        </div>
      ) : null}

      <main>{children}</main>

      <footer className="text-white" style={{ background: "color-mix(in srgb, var(--school-primary) 30%, #0b1020)" }}>
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-3">
          <div>
            <div className="flex items-center gap-3">
              <SchoolMark data={data} size={40} />
              <p className="font-display text-lg font-bold leading-tight">{data.displayName}</p>
            </div>
            {data.motto ? <p className="mt-3 text-sm italic text-white/75">“{data.motto}”</p> : null}
            <p className="mt-3 text-sm text-white/70">{data.tagline}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/60">Quick links</p>
            <ul className="mt-3 space-y-2 text-sm">
              {[...SITE_NAV, { page: "portal" as SitePage, label: "Portal", path: "/portal" }].map((n) => (
                <li key={n.page}>
                  <SiteLink path={n.path} base={base} className="text-white/85 hover:text-white hover:underline">
                    {n.label}
                  </SiteLink>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/60">Reach us</p>
            <ul className="mt-3 space-y-3 text-sm text-white/85">
              <li className="flex gap-2.5"><MapPin className="mt-0.5 size-4 shrink-0" /> {data.address}</li>
              {data.phone ? <li className="flex gap-2.5"><Phone className="mt-0.5 size-4 shrink-0" /> {data.phone}</li> : null}
              {data.email ? <li className="flex gap-2.5"><Mail className="mt-0.5 size-4 shrink-0" /> {data.email}</li> : null}
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10 py-4 text-center text-xs text-white/60">
          © {new Date().getFullYear()} {data.displayName}
          {data.showPoweredBy ? (
            <>
              {" · Powered by "}
              <a href="https://schoolpaylite.com.ng" className="font-medium text-white/80 underline underline-offset-2">
                SchoolPay Lite
              </a>
            </>
          ) : null}
        </div>
      </footer>
    </div>
  );
}

/** Colour-tinted page title band used at the top of inner pages. */
export function PageBanner({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <section
      className="text-white"
      style={{ background: "linear-gradient(135deg, var(--school-primary), color-mix(in srgb, var(--school-primary) 55%, black))" }}
    >
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-5xl">{title}</h1>
        {subtitle ? <p className="mt-3 max-w-2xl text-base text-white/85 sm:text-lg">{subtitle}</p> : null}
      </div>
    </section>
  );
}

export function schoolBase(slug: string, onOwnAddress: boolean): string {
  return onOwnAddress ? "" : getSchoolPublicUrl(slug);
}
