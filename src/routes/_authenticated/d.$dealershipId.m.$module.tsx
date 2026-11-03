import { pageMeta } from "@/lib/route-meta";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { ModulePlaceholder } from "@/components/ModulePlaceholder";
import { DEALERSHIP_MODULES } from "@/lib/modules";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/m/$module")({
  head: () => pageMeta("Deferred dealership module — DealerIQ Sales Hub", "Planned dealership capability status."),
  loader: ({ params }) => {
    const module = DEALERSHIP_MODULES.find((m) => m.slug === params.module);
    if (!module) throw notFound();
    return { module };
  },
  component: () => <ModulePlaceholder module={Route.useLoaderData().module} />,
});
