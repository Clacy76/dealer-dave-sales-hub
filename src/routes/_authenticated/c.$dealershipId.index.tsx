import { createFileRoute, Navigate } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { useViewpoint } from "@/lib/use-viewpoint";
import { isManagementView } from "@/lib/workspace-viewpoint";
import { SalesTower } from "@/components/tower/SalesTower";
import { DashboardAssistant } from "@/components/assistant/DashboardAssistant";

export const Route = createFileRoute("/_authenticated/c/$dealershipId/")({
  head: () => pageMeta("My dashboard — DealerIQ Salesperson", "Your own sales dashboard: your numbers, your game plan and your manager's game plan of the day."),
  component: SalespersonDashboard,
});

/** Where every salesperson starts: their own board, never store-wide. A management viewpoint keeps its own dashboard. */
function SalespersonDashboard() {
  const { dealershipId } = Route.useParams();
  const { dealership, roles, user, viewpoint } = useViewpoint(dealershipId);
  if (isManagementView(viewpoint)) return <Navigate to="/d/$dealershipId" params={{ dealershipId }} replace />;
  return (
    <DashboardAssistant dealershipId={dealershipId} roles={roles}>
      <div className="pb-24">
        <SalesTower dealershipId={dealershipId} dealershipName={dealership?.name ?? "Dealership"} roles={roles} me={user.id} scope="c" viewAs="salesperson" />
      </div>
    </DashboardAssistant>
  );
}
