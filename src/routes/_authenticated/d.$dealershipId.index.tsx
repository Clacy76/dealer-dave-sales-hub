import { pageMeta } from "@/lib/route-meta";
import { createFileRoute, Navigate } from "@tanstack/react-router";
import { DashboardAssistant } from "@/components/assistant/DashboardAssistant";
import { usePrefs } from "@/lib/i18n";
import { SalesTower } from "@/components/tower/SalesTower";
import { useViewpoint } from "@/lib/use-viewpoint";
import type { ViewAs } from "@/lib/tower/view-as";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/")({
  head: () => pageMeta("Inventory dashboard — DealerIQ Sales Hub", "Dealership inventory and print portal overview."),
  component: Dashboard,
});

function Dashboard() {
  const { dealershipId } = Route.useParams();
  const { dealership, roles, user, viewpoint, selectViewpoint } = useViewpoint(dealershipId);
  const towerView: ViewAs | undefined = viewpoint === "owner" || viewpoint === "manager" || viewpoint === "salesperson" ? viewpoint : undefined;
  const { prefs } = usePrefs();
  const style = prefs.dashboardTheme ?? "modern";
  // In the Modern look, Salesperson view keeps its own salesperson dashboard.
  if (style !== "tower" && viewpoint === "salesperson") return <Navigate to="/c/$dealershipId" params={{ dealershipId }} replace />;
  // Both looks render the same Sales Tower board (sections, tabs, data and actions); the look only changes its skin in styles.css.
  return (
    <DashboardAssistant dealershipId={dealershipId} roles={roles}>
      <div className="pb-24">
        <SalesTower dealershipId={dealershipId} dealershipName={dealership?.name ?? "Dealership"} roles={roles} me={user.id} scope="d" {...(towerView ? { viewAs: towerView, onViewAs: (v: ViewAs) => { selectViewpoint(v, `/d/${dealershipId}`); } } : {})} />
      </div>
    </DashboardAssistant>
  );
}
