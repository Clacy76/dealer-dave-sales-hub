import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { LeadsPage } from "@/components/workspace/LeadsPage";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/leads/")({
  head: () => pageMeta("Leads — DealerIQ Sales Hub", "Search and organize your dealership's customers by status, then open a lead for its next action."),
  component: Page,
});

function Page() {
  const { dealershipId } = Route.useParams();
  return <LeadsPage dealershipId={dealershipId} />;
}
