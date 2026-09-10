/**
 * Public per-school homepage: /s/[school-slug]
 *
 * ROUTING NOTE: this is the thin path-based layer. Swapping to subdomain
 * routing later only requires resolving the slug from the host header in
 * `getSchoolHomepageServer`'s caller (or a new resolver) — the page itself
 * (src/components/school-home/*) never changes.
 */
import { createFileRoute, Link } from "@tanstack/react-router";

import { getSchoolHomepageServer } from "@/lib/homepage.server";
import { buildSchoolSiteData } from "@/lib/school-homepage";
import { SchoolHomepage } from "@/components/school-home/SchoolHomepage";
import { useAsync } from "@/lib/supabase-data";

export const Route = createFileRoute("/s/$schoolSlug")({
  head: () => ({
    meta: [
      { name: "description", content: "Admissions, academics and campus life." },
    ],
  }),
  component: SchoolSiteRoute,
});

function SchoolSiteRoute() {
  const slug = Route.useParams({ select: (p) => p.schoolSlug as string });
  // The template is fixed per school; useAsync caches on the slug so the
  // public resolver server fn is called once per visit.
  const { data: result, loading, error } = useAsync(async () => {
    const res = await getSchoolHomepageServer({ data: { slug } });
    if (!res.ok) throw new Error(res.error);
    return res;
  }, [slug]);

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-background">
        <p className="text-sm text-muted-foreground">Loading school…</p>
      </div>
    );
  }

  if (error || !result?.ok) {
    return (
      <div className="grid min-h-screen place-items-center bg-background px-4">
        <div className="max-w-md text-center">
          <h1 className="font-display text-4xl font-bold text-foreground">404</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            We couldn't find that school. Check the link or browse schools on
            SchoolPay Lite.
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

  const data = buildSchoolSiteData(result.school, result.settings);

  return (
    <>
      <title>{`${data.displayName} — Admissions & Campus Life`}</title>
      <SchoolHomepage data={data} />
    </>
  );
}
