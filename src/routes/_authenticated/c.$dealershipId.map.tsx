import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { PageHeader } from "@/components/WorkspaceShell";
import { useWorkspace } from "@/lib/use-workspace";
import { isManager } from "@/lib/modules";
import { OpportunityMap } from "@/components/map/OpportunityMap";

export const Route = createFileRoute("/_authenticated/c/$dealershipId/map")({
  head: () => pageMeta("Customer Opportunity Map — DealerIQ", "See your leads by city and ZIP: due follow-ups, appointments and sold customers, without live location tracking."),
  component: MapPage,
});

function MapPage() {
  const { dealershipId } = Route.useParams();
  const { user, roles } = useWorkspace(dealershipId);
  return (
    <>
      <PageHeader eyebrow="Customers" title="Opportunity Map" description="Leads grouped by the city or ZIP they shared. Click an area to see its leads." />
      <OpportunityMap dealershipId={dealershipId} userId={user.id} canSeeAll={isManager(roles)} />
    </>
  );
}
