import { createFileRoute } from "@tanstack/react-router";

import { SchoolInnerPage, loadSchoolPage, schoolPageHead } from "@/components/school-home/SchoolPageView";

export const Route = createFileRoute("/admission")({
  loader: () => loadSchoolPage(),
  head: ({ loaderData }) => schoolPageHead("admission", loaderData),
  component: Page,
});

function Page() {
  return <SchoolInnerPage page="admission" loaderData={Route.useLoaderData()} />;
}
