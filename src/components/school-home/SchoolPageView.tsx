/** Picks the right page component and wraps it in the school site frame. */
import { notFound } from "@tanstack/react-router";

import { getSubdomainSchoolServer, type GetSubdomainSchoolResult } from "@/lib/homepage.server";
import { buildSchoolSiteData, type SchoolSiteData } from "@/lib/school-homepage";
import { getSchoolPublicUrl } from "@/lib/url";
import { SiteLayout, type SitePage } from "./SiteLayout";
import { AboutPage, AdmissionPage, ContactPage, FaqPage, HomePage, PortalPage } from "./SitePages";

const TITLES: Record<SitePage, string> = {
  home: "Admissions & Campus Life",
  about: "About us",
  admission: "Admission",
  contact: "Contact us",
  faq: "FAQ",
  portal: "School portal",
};

/** Loader for inner pages: they only exist on a school's own address. */
export async function loadSchoolPage(): Promise<GetSubdomainSchoolResult> {
  const result = await getSubdomainSchoolServer();
  if (!result.subdomain || !result.result.ok) throw notFound();
  return result;
}

export function schoolPageHead(page: SitePage, loaderData: GetSubdomainSchoolResult | undefined) {
  if (!loaderData?.subdomain || !loaderData.result.ok) return { meta: [{ name: "robots", content: "noindex" }] };
  const d = buildSchoolSiteData(loaderData.result.school, loaderData.result.settings);
  return {
    meta: [
      { title: `${page === "home" ? d.displayName : `${TITLES[page]} | ${d.displayName}`}${page === "home" ? ` — ${TITLES.home}` : ""}` },
      { name: "description", content: d.tagline || `${d.displayName} — admissions and school portal.` },
      { property: "og:title", content: d.displayName },
    ],
    links: [
      { rel: "canonical", href: `${getSchoolPublicUrl(d.slug)}${page === "home" ? "" : `/${page}`}` },
      ...(d.faviconUrl ? [{ rel: "icon", href: d.faviconUrl }] : []),
    ],
  };
}

export function SchoolPageView({ page, data, base = "" }: { page: SitePage; data: SchoolSiteData; base?: string }) {
  const props = { data, base };
  return (
    <SiteLayout data={data} page={page} base={base}>
      {page === "home" ? <HomePage {...props} /> : null}
      {page === "about" ? <AboutPage {...props} /> : null}
      {page === "admission" ? <AdmissionPage {...props} /> : null}
      {page === "contact" ? <ContactPage {...props} /> : null}
      {page === "faq" ? <FaqPage {...props} /> : null}
      {page === "portal" ? <PortalPage {...props} /> : null}
    </SiteLayout>
  );
}

/** Used by the inner-page routes. */
export function SchoolInnerPage({ page, loaderData }: { page: SitePage; loaderData: GetSubdomainSchoolResult }) {
  if (!loaderData.subdomain || !loaderData.result.ok) return null;
  const data = buildSchoolSiteData(loaderData.result.school, loaderData.result.settings);
  return <SchoolPageView page={page} data={data} />;
}
