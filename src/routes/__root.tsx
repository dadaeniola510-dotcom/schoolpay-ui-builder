import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { AppStateProvider } from "@/lib/app-state";
import { AuthProvider } from "@/lib/auth-context";
import { canonicalUrl } from "@/lib/url";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  const err = error instanceof Error ? error : new Error(String(error));
  console.error(err);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(err, { boundary: "tanstack_root_error_component" });
  }, [err]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: (ctx) => {
    // Canonical/OG URL for the current page, built from the trusted APP_URL —
    // never the request Host header (prevents host-header URL poisoning).
    const leaf = ctx.matches[ctx.matches.length - 1];
    // The school public route (/s/$schoolSlug) and the index route (/) both
    // emit their own canonical/og:url (the index route handles both platform
    // and subdomain cases), so the root skips them for those routes.
    const isSchoolPath = leaf?.pathname?.startsWith("/s/") ?? false;
    const isIndexRoute = leaf?.pathname === "/";
    const skipCanonical = isSchoolPath || isIndexRoute;
    const pathname = leaf?.pathname ?? "/";
    const canonical = canonicalUrl(pathname);
    return {
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
        { name: "theme-color", content: "#12213B" },
        { name: "mobile-web-app-capable", content: "yes" },
        { name: "apple-mobile-web-app-capable", content: "yes" },
        { name: "apple-mobile-web-app-title", content: "SchoolPay" },
        { title: "SchoolPay Lite — School Management Platform for Nigerian Schools" },
        {
          name: "description",
          content:
            "SchoolPay Lite helps Nigerian schools manage fees, payments, attendance, exams, report cards, homework, parent communication and AI study assistance — all in one secure platform.",
        },
        { property: "og:title", content: "SchoolPay Lite — School Management Platform" },
        {
          property: "og:description",
          content:
            "Everything your school needs in one place: fees, payments, attendance, exams, report cards, communication and AI study tools. Built for Nigerian schools.",
        },
        { property: "og:type", content: "website" },
        ...(skipCanonical ? [] : [{ property: "og:url", content: canonical }]),
        { name: "twitter:card", content: "summary_large_image" },
      ],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            name: "SchoolPay Lite",
            applicationCategory: "EducationalApplication",
            operatingSystem: "Web",
            url: "https://schoolpaylite.com.ng",
            description:
              "School management platform for Nigerian private schools: fees and online payments, attendance, CBT exams, report cards, timetables, homework and parent messaging.",
            areaServed: "NG",
            offers: { "@type": "Offer", priceCurrency: "NGN", description: "Custom price based on the number of pupils" },
          }),
        },
      ],
      links: [
        ...(skipCanonical ? [] : [{ rel: "canonical", href: canonical }]),
        { rel: "manifest", href: "/manifest.webmanifest" },
        { rel: "apple-touch-icon", href: "/icons/apple-touch-icon.png" },
        {
          rel: "stylesheet",
          href: appCss,
      },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Inter:wght@400;600;700&family=IBM+Plex+Mono:wght@400;500&display=swap",
      },
      { rel: "icon", href: "/favicon.ico", type: "image/x-icon" },
    ],
    };
  },

  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  // Offline fallback + installability (production only, so dev HMR is unaffected).
  useEffect(() => {
    if (!import.meta.env.PROD || typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <AppStateProvider>
          {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
          <Outlet />
        </AppStateProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
