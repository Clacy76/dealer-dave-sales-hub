import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { PageHeader } from "@/components/WorkspaceShell";
import { DealerNetwork } from "@/components/network/DealerNetwork";
import { useWorkspace } from "@/lib/use-workspace";
import { isManager } from "@/lib/modules";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/marketplace")({
  head: () => pageMeta("Marketplace — DealerIQ", "Choose whether this dealership's public inventory appears in the DealerIQ Marketplace and answer shopper requests."),
  component: Page,
});

function Page() {
  const { dealershipId } = Route.useParams();
  const { roles } = useWorkspace(dealershipId);
  return <div>
    <PageHeader title="Marketplace" description="Free inventory listing and shopper requests for this dealership only." />
    {isManager(roles) ? <DealerNetwork dealershipId={dealershipId} /> : <p className="text-sm text-muted-foreground">Marketplace settings and requests are available to this dealership's managers.</p>}
  </div>;
}
