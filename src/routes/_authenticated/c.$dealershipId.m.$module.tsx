import { pageMeta } from "@/lib/route-meta";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { ModulePlaceholder } from "@/components/ModulePlaceholder";
import { CONSULTANT_MODULES } from "@/lib/modules";
import { MyTraining } from "@/components/academy/MyTraining";
import { PageHeader } from "@/components/WorkspaceShell";

export const Route = createFileRoute("/_authenticated/c/$dealershipId/m/$module")({
  head: () => pageMeta("Deferred consultant module — DealerIQ Sales Hub", "Planned consultant capability status."),
  loader: ({ params }) => {
    const module = CONSULTANT_MODULES.find((m) => m.slug === params.module);
    if (!module) throw notFound();
    return { module };
  },
  component: () => {
    const { module } = Route.useLoaderData();
    if (module.slug === "academy") return <><PageHeader title="Academy training" description="Browse real DealerIQ Academy courses. Lessons, quizzes and progress open in Academy." /><div className="max-w-2xl"><MyTraining limit={50} /></div></>;
    return <ModulePlaceholder module={module} />;
  },
});
