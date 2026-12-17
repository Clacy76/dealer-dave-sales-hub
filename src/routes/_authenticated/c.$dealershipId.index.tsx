import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { useViewpoint } from "@/lib/use-viewpoint";
import { isManagementView } from "@/lib/workspace-viewpoint";
import { SalesTower } from "@/components/tower/SalesTower";
import { DashboardAssistant } from "@/components/assistant/DashboardAssistant";
import { MyGamePlan } from "@/components/team/MyGamePlan";
import { GamePlan } from "@/components/team/GamePlan";
import { MeetingControls } from "@/components/team/MeetingControls";
import { usePrefs } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/c/$dealershipId/")({
  head: () => pageMeta("My dashboard — DealerIQ Salesperson", "Your own sales dashboard: your numbers, your game plan and your manager's game plan of the day."),
  component: SalespersonDashboard,
});

/** Where every salesperson starts: their own board, never store-wide. A management viewpoint keeps its own dashboard. */
function SalespersonDashboard() {
  const { dealershipId } = Route.useParams();
  const { dealership, roles, user, viewpoint } = useViewpoint(dealershipId);
  const { prefs } = usePrefs();
  const tower = prefs.dashboardTheme === "tower";
  if (isManagementView(viewpoint)) return <Navigate to="/d/$dealershipId" params={{ dealershipId }} replace />;
  return (
    <DashboardAssistant dealershipId={dealershipId} roles={roles}>
      {tower ? (
        <div className="pb-24">
          <SalesTower dealershipId={dealershipId} dealershipName={dealership?.name ?? "Dealership"} roles={roles} me={user.id} scope="c" viewAs="salesperson" />
        </div>
      ) : (
        <div className="dashboard-home editorial-home mx-auto max-w-[1400px] space-y-6">
          <header className="pt-3">
            <p className="text-xs text-muted-foreground">DealerIQ 2.0 · {dealership?.name}</p>
            <h1 className="mt-2 text-3xl font-semibold">My dashboard</h1>
            <p className="mt-2 text-sm text-muted-foreground">Your day: your game plan, your manager's game plan and today's appointments.</p>
          </header>
          <MyGamePlan dealershipId={dealershipId} me={user.id} />
          <GamePlan dealershipId={dealershipId} me={user.id} />
          <section aria-label="Today's appointments and sales meetings" className="border-t py-3">
            <h2 className="font-display text-lg font-semibold">Today’s Appointments</h2>
            <Link to="/c/$dealershipId/calendar" params={{ dealershipId }} className="inline-flex min-h-11 items-center text-sm text-primary">View appointments</Link>
            <MeetingControls dealershipId={dealershipId} manager={false} />
          </section>
        </div>
      )}
    </DashboardAssistant>
  );
}
