import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { TradeInsPage } from "@/components/workspace/TradeInsPage";

export const Route = createFileRoute("/_authenticated/c/$dealershipId/trade-ins")({
  head: () => pageMeta("Trade-Ins — DealerIQ Salesperson", "Review authorized trade-in photo packets within the salesperson workspace."),
  component: Page,
});

function Page() {
  const { dealershipId } = Route.useParams();
  return <TradeInsPage dealershipId={dealershipId} />;
}
