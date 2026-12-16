import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { LeadsPage } from "@/components/workspace/LeadsPage";
import { leadSearch } from "@/lib/crm/lead-progression";

export const Route = createFileRoute("/_authenticated/c/$dealershipId/leads/")({
  validateSearch: leadSearch,
  head: () => pageMeta("My Leads — DealerIQ Salesperson", "Search and work your authorized dealership leads without leaving the salesperson workspace."),
  component: Page,
});

function Page() {
  const { dealershipId } = Route.useParams();
  const search = Route.useSearch();
  return <LeadsPage dealershipId={dealershipId} search={search} scope="c" />;
}
