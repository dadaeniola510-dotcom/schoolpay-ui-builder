import { createFileRoute } from "@tanstack/react-router";

import { SchoolInnerPage, loadSchoolPage, schoolPageHead } from "@/components/school-home/SchoolPageView";

export const Route = createFileRoute("/faq")({
  loader: () => loadSchoolPage(),
  head: ({ loaderData }) => schoolPageHead("faq", loaderData),
  component: Page,
});

function Page() {
  return <SchoolInnerPage page="faq" loaderData={Route.useLoaderData()} />;
}
