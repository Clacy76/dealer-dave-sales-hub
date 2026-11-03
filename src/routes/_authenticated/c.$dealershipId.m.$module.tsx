import { pageMeta } from "@/lib/route-meta";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { ModulePlaceholder } from "@/components/ModulePlaceholder";
import { CONSULTANT_MODULES } from "@/lib/modules";

export const Route = createFileRoute("/_authenticated/c/$dealershipId/m/$module")({
  head: () => pageMeta("Deferred consultant module — DealerIQ Sales Hub", "Planned consultant capability status."),
  loader: ({ params }) => {
    const module = CONSULTANT_MODULES.find((m) => m.slug === params.module);
    if (!module) throw notFound();
    return { module };
  },
  component: () => <ModulePlaceholder module={Route.useLoaderData().module} />,
});
