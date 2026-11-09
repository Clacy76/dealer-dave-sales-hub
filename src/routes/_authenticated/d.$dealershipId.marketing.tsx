import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { MarketingWorkspace } from "@/components/marketing/MarketingWorkspace";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/marketing")({
  head: () => pageMeta("Marketing — DealerIQ", "Dealership marketing approvals, brand rules, promotions and content calendar."),
  component: () => <MarketingWorkspace dealershipId={Route.useParams().dealershipId} />,
});
