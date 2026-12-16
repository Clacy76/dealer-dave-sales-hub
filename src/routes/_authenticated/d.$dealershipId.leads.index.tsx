import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { LeadsPage } from "@/components/workspace/LeadsPage";
import { leadSearch } from "@/lib/crm/lead-progression";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/leads/")({
  validateSearch: leadSearch,
  head: () => pageMeta("Leads — DealerIQ Sales Hub", "Search and organize your dealership's customers by status, then open a lead for its next action."),
  component: Page,
});

function Page() {
  const { dealershipId } = Route.useParams();
  const search = Route.useSearch();
  return <LeadsPage dealershipId={dealershipId} search={search} />;
}
