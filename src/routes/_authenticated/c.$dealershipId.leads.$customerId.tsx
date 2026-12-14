import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { LeadDetailPage } from "@/components/workspace/LeadDetailPage";

export const Route = createFileRoute("/_authenticated/c/$dealershipId/leads/$customerId")({
  head: () => pageMeta("Customer Lead — DealerIQ Salesperson", "Review an authorized customer lead and return to your salesperson lead list."),
  component: Page,
});

function Page() {
  const { dealershipId, customerId } = Route.useParams();
  return <LeadDetailPage dealershipId={dealershipId} customerId={customerId} scope="c" />;
}
