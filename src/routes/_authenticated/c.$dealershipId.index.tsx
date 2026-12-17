import { createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { useViewpoint } from "@/lib/use-viewpoint";
import { isManagementView } from "@/lib/workspace-viewpoint";
import { SalesTower } from "@/components/tower/SalesTower";
import { DashboardAssistant } from "@/components/assistant/DashboardAssistant";

export const Route = createFileRoute("/_authenticated/c/$dealershipId/")({
  head: () => pageMeta("My dashboard — DealerIQ Salesperson", "Your own sales dashboard: your numbers, your game plan and your manager's game plan of the day."),
  component: SalespersonDashboard,
});

/** Where every salesperson starts: their own board, never store-wide. A management viewpoint keeps its own dashboard.
 *  Modern and Sales Tower render the same board (tiles, tabs, match-up, sections, actions); the look only changes its skin in styles.css. */
function SalespersonDashboard() {
  const { dealershipId } = Route.useParams();
  const { dealership, roles, user, viewpoint, selectViewpoint } = useViewpoint(dealershipId);
  // The layout sends a management viewpoint to the store dashboard; rendering a second redirect here made the two fight and freeze the page.
  if (isManagementView(viewpoint)) return null;
  return (
    <DashboardAssistant dealershipId={dealershipId} roles={roles}>
      <div className="pb-24">
        <SalesTower dealershipId={dealershipId} dealershipName={dealership?.name ?? "Dealership"} roles={roles} me={user.id} scope="c" viewAs="salesperson" onViewAs={(v) => { selectViewpoint(v); }} />
      </div>
    </DashboardAssistant>
  );
}
