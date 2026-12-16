import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { LotTrafficPage } from "@/components/traffic/LotTrafficPage";
import { trafficSearch } from "@/lib/traffic/queries";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/lot-traffic")({
  validateSearch: trafficSearch,
  head: () => pageMeta("Digital Lot Traffic — DealerIQ Sales Hub", "See who is opening your dealership's QR links right now, what they looked at and which guests became verified leads."),
  component: Page,
});

function Page() {
  const { dealershipId } = Route.useParams();
  const search = Route.useSearch();
  return <LotTrafficPage dealershipId={dealershipId} search={search} />;
}
