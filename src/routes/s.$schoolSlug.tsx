/**
 * Public per-school homepage.
 *
 * Resolved two ways:
 *   - Subdomain (canonical): https://{school-slug}.schoolpaylite.com.ng
 *     server.ts rewrites the subdomain root to this route; the slug comes from
 *     the validated host header (tenant resolution only).
 *   - Path (dev/fallback): /s/{school-slug}
 *
 * The page itself (src/components/school-home/*) never changes; only this thin
 * route wrapper resolves the tenant and sets per-school SEO head tags. The
 * canonical/og:url is always the subdomain URL, never the path.
 */
import { createFileRoute, Link, notFound } from "@tanstack/react-router";

import { getSchoolHomepageServer, type GetSchoolHomepageResult } from "@/lib/homepage.server";
import { buildSchoolSiteData } from "@/lib/school-homepage";
import { SchoolPageView } from "@/components/school-home/SchoolPageView";
import { getSchoolPublicUrl } from "@/lib/url";

export const Route = createFileRoute("/s/$schoolSlug")({
  loader: async ({ params }): Promise<GetSchoolHomepageResult> => {
    const slug = (params.schoolSlug as string) ?? "";
    let res: GetSchoolHomepageResult;
    try {
      res = await getSchoolHomepageServer({ data: { slug } });
    } catch {
      throw notFound();
    }
    if (!res.ok) throw notFound();
    return res;
  },
  head: ({ loaderData, params }) => {
    const slug = (params.schoolSlug as string) ?? "";
    const url = getSchoolPublicUrl(slug);
    if (!loaderData?.ok) {
      // Nonexistent/inactive school — don't index a 404.
      return { meta: [{ name: "robots", content: "noindex" }] };
    }
    const data = buildSchoolSiteData(loaderData.school, loaderData.settings);
    const description =
      data.tagline || `${data.displayName} — admissions, academics and campus life.`;
    const links = [
      { rel: "canonical", href: url },
      ...(data.faviconUrl ? [{ rel: "icon", href: data.faviconUrl }] : []),
    ];
    return {
      meta: [
        { title: `${data.displayName} — Admissions & Campus Life` },
        { name: "description", content: description },
        { property: "og:title", content: data.displayName },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:url", content: url },
      ],
      links,
    };
  },
  component: SchoolSiteRoute,
  notFoundComponent: SchoolNotFound,
});

function SchoolSiteRoute() {
  const result = Route.useLoaderData();
  if (!result?.ok) return null; // loader throws notFound() otherwise — defensive only
  const data = buildSchoolSiteData(result.school, result.settings);
  return <SchoolPageView page="home" data={data} base={getSchoolPublicUrl(data.slug)} />;
}

function SchoolNotFound() {
  return (
    <div className="grid min-h-screen place-items-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="font-display text-4xl font-bold text-foreground">404</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          We couldn't find that school. Check the link or browse schools on SchoolPay Lite.
        </p>
        <Link
          to="/"
          className="mt-6 inline-block rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground"
        >
          Go home
        </Link>
      </div>
    </div>
  );
}
