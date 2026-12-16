import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { Ballpark } from "@/components/league/Ballpark";
import { useWorkspace } from "@/lib/use-workspace";
import { canOpenDealerPath } from "@/lib/workspace-access";

export const Route = createFileRoute("/_authenticated/c/$dealershipId/league")({
  head: () => pageMeta("My Matchup — DealerIQ", "Your weekly sales matchup, line score and league standings."),
  component: Page,
});

function Page() {
  const { dealershipId } = Route.useParams();
  const { roles, platformAdmin } = useWorkspace(dealershipId);
  // The Sales Tower lives on the dashboard; people who may not open it go back to their Leads home instead.
  const tower = canOpenDealerPath(roles, `/d/${dealershipId}`, `/d/${dealershipId}`, platformAdmin);
  return <Ballpark dealershipId={dealershipId} back={tower ? { to: "/d/$dealershipId", label: "Back to Sales Tower" } : { to: "/c/$dealershipId/leads", label: "Back to Leads" }} />;
}
