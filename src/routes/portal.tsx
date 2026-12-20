import { createFileRoute } from "@tanstack/react-router";

import { SchoolInnerPage, loadSchoolPage, schoolPageHead } from "@/components/school-home/SchoolPageView";

export const Route = createFileRoute("/portal")({
  loader: () => loadSchoolPage(),
  head: ({ loaderData }) => schoolPageHead("portal", loaderData),
  component: Page,
});

function Page() {
  return <SchoolInnerPage page="portal" loaderData={Route.useLoaderData()} />;
}
