import { createFileRoute, Link } from "@tanstack/react-router";
import { isDealerOwner } from "@/lib/team/roles";
import { useQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { InventoryList } from "@/components/inventory/InventoryList";
import { useWorkspace } from "@/lib/use-workspace";
import { canEditInventory, conflictsQuery } from "@/lib/inventory/queries";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/inventory/")({
  head: () => ({
    meta: [
      { title: "Inventory — DealerIQ Platform" },
      { name: "description", content: "Vehicle photo cards, filters, manual entry and CSV imports." },
      { property: "og:title", content: "Inventory — DealerIQ Platform" },
      { property: "og:description", content: "Dealership vehicle inventory." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: InventoryPage,
});

function InventoryPage() {
  const { dealershipId } = Route.useParams();
  const { roles } = useWorkspace(dealershipId);
  const edit = canEditInventory(roles);
  const { data: conflicts = [] } = useQuery({ ...conflictsQuery(dealershipId), enabled: edit });
  const base = `/d/${dealershipId}/inventory`;
  return (
    <>
      <PageHeader
        title="Inventory"
        description="Every vehicle keeps a permanent ID and reserved public link, even across re-imports."
        action={edit ? (
          <div className="flex flex-wrap gap-2">
            {isDealerOwner(roles) && <Button asChild variant="outline"><Link to="/d/$dealershipId/demo" params={{ dealershipId }}>Demo Inventory Manager</Link></Button>}
            <Button asChild variant="outline"><Link to="/d/$dealershipId/inventory/imports" params={{ dealershipId }}>Import history{conflicts.length ? ` (${conflicts.length} to review)` : ""}</Link></Button>
            <Button asChild variant="outline"><Link to="/d/$dealershipId/inventory/import" params={{ dealershipId }}>Import CSV</Link></Button>
            <Button asChild variant="outline"><Link to="/d/$dealershipId/inventory/scrape" params={{ dealershipId }}>Scrape website</Link></Button>
            <Button asChild><Link to="/d/$dealershipId/inventory/new" params={{ dealershipId }}>Add vehicle</Link></Button>
          </div>
        ) : undefined}
      />
      <InventoryList dealershipId={dealershipId} linkBase={base} />
    </>
  );
}
