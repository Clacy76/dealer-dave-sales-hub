import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { TradeInsPage } from "@/components/workspace/TradeInsPage";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/trade-ins")({
  head: () => pageMeta("Trade-In Intake — DealerIQ", "Review shopper trade-in photo packets sent to your appraisal team."),
  component: Page,
});

function Page() {
  const { dealershipId } = Route.useParams();
  return <TradeInsPage dealershipId={dealershipId} />;
}
