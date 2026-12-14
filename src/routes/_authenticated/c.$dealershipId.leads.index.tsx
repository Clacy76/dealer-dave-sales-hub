import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { LeadsPage } from "@/components/workspace/LeadsPage";

export const Route = createFileRoute("/_authenticated/c/$dealershipId/leads/")({
  head: () => pageMeta("My Leads — DealerIQ Salesperson", "Search and work your authorized dealership leads without leaving the salesperson workspace."),
  component: Page,
});

function Page() {
  const { dealershipId } = Route.useParams();
  return <LeadsPage dealershipId={dealershipId} scope="c" />;
}
