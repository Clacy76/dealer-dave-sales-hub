import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { LeadDetailPage } from "@/components/workspace/LeadDetailPage";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/leads/$customerId")({
  head: () => pageMeta("Lead — DealerIQ Sales Hub", "One customer's vehicle, D.A.I.V.E. conversation, appointments, trade-in and deal status with the next action."),
  component: Page,
});

function Page() {
  const { dealershipId, customerId } = Route.useParams();
  return <LeadDetailPage dealershipId={dealershipId} customerId={customerId} />;
}
