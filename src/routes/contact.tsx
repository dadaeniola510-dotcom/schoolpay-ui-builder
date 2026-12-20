import { createFileRoute } from "@tanstack/react-router";

import { SchoolInnerPage, loadSchoolPage, schoolPageHead } from "@/components/school-home/SchoolPageView";

export const Route = createFileRoute("/contact")({
  loader: () => loadSchoolPage(),
  head: ({ loaderData }) => schoolPageHead("contact", loaderData),
  component: Page,
});

function Page() {
  return <SchoolInnerPage page="contact" loaderData={Route.useLoaderData()} />;
}
