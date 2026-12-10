import { createFileRoute, Link } from "@tanstack/react-router";
import { isDealerManager } from "@/lib/team/roles";
import { Car, Printer, History, Upload, Globe, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader, Denied } from "@/components/WorkspaceShell";
import { useWorkspace } from "@/lib/use-workspace";
import { canPrintInventory } from "@/lib/workspace-access";
import { pageMeta } from "@/lib/route-meta";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/inventory-manager")({
  head: () => pageMeta("Inventory Manager — DealerIQ", "Dealership inventory, vehicle stickers, print previews and import history."),
  component: InventoryManager,
});
function InventoryManager() {
  const { dealershipId } = Route.useParams();
  const { roles } = useWorkspace(dealershipId);
  if (!canPrintInventory(roles)) return <Denied message="Inventory printing access is required." />;
  return <>
    <PageHeader title="Inventory Manager" description="Vehicle inventory & sticker printing" action={<Button asChild><Link to="/d/$dealershipId/print" params={{ dealershipId }}><Printer className="size-4" />Print stickers</Link></Button>} />
    <nav aria-label="Inventory manager tools" className="grid gap-3 border-y border-border py-5 sm:grid-cols-2">
      <Button asChild variant="outline" className="justify-start"><Link to="/d/$dealershipId/inventory" params={{ dealershipId }}><Car className="size-4" />Vehicle inventory</Link></Button>
      <Button asChild variant="outline" className="justify-start"><Link to="/d/$dealershipId/print" params={{ dealershipId }}><Printer className="size-4" />Sticker studio & print history</Link></Button>
      <Button asChild variant="outline" className="justify-start"><Link to="/d/$dealershipId/inventory/import" params={{ dealershipId }}><Upload className="size-4" />Import inventory</Link></Button>
      <Button asChild variant="outline" className="justify-start"><Link to="/d/$dealershipId/inventory/scrape" params={{ dealershipId }}><Globe className="size-4" />Scrape website</Link></Button>
      <Button asChild variant="outline" className="justify-start"><Link to="/d/$dealershipId/inventory/imports" params={{ dealershipId }}><History className="size-4" />Import history</Link></Button>
      {isDealerManager(roles) && <Button asChild variant="outline" className="justify-start"><Link to="/d/$dealershipId/integrations" params={{ dealershipId }}><RefreshCw className="size-4" />Feed setup & sync logs</Link></Button>}
    </nav>
  </>;
}