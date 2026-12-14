import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/WorkspaceShell";
import { InventoryList } from "@/components/inventory/InventoryList";

export const Route = createFileRoute("/_authenticated/c/$dealershipId/inventory/")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Inventory — DealerIQ Consultant" },
      { name: "description", content: "Browse your dealership's vehicles." },
      { property: "og:title", content: "Inventory — DealerIQ Consultant" },
      { property: "og:description", content: "Consultant inventory browser." },
    ],
  }),
  component: () => {
    const { dealershipId } = Route.useParams();
    return (
      <>
        <PageHeader title="Inventory" description="View only. Search the dealership inventory and open vehicle details." />
        <InventoryList dealershipId={dealershipId} viewOnly />
      </>
    );
  },
});
