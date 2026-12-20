import { createFileRoute } from "@tanstack/react-router";

import { SchoolInnerPage, loadSchoolPage, schoolPageHead } from "@/components/school-home/SchoolPageView";

export const Route = createFileRoute("/about")({
  loader: () => loadSchoolPage(),
  head: ({ loaderData }) => schoolPageHead("about", loaderData),
  component: Page,
});

function Page() {
  return <SchoolInnerPage page="about" loaderData={Route.useLoaderData()} />;
}
