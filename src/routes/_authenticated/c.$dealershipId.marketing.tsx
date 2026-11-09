import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { MarketingWorkspace } from "@/components/marketing/MarketingWorkspace";

export const Route = createFileRoute("/_authenticated/c/$dealershipId/marketing")({
  head: () => pageMeta("AI Marketing Studio — DealerIQ", "Draft, approve and schedule social posts and blogs from real dealership inventory."),
  component: () => <MarketingWorkspace dealershipId={Route.useParams().dealershipId} />,
});
