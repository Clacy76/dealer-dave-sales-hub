import { createFileRoute, Link } from "@tanstack/react-router";
import { pageMeta } from "@/lib/route-meta";
import { useViewpoint } from "@/lib/use-viewpoint";
import { isManagementView, VIEWPOINT_LABEL } from "@/lib/workspace-viewpoint";
import { SalesTower } from "@/components/tower/SalesTower";
import { DashboardAssistant } from "@/components/assistant/DashboardAssistant";
import { MyGamePlan } from "@/components/team/MyGamePlan";
import { GamePlan } from "@/components/team/GamePlan";
import { MatchupCard } from "@/components/league/MatchupCard";
import { MeetingControls } from "@/components/team/MeetingControls";
import { usePrefs } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/c/$dealershipId/")({
  head: () => pageMeta("My dashboard — DealerIQ Salesperson", "Your own sales dashboard: your numbers, your game plan and your manager's game plan of the day."),
  component: SalespersonDashboard,
});

/** Where every salesperson starts: their own board, never store-wide. A management viewpoint keeps its own dashboard. */
function SalespersonDashboard() {
  const { dealershipId } = Route.useParams();
  const { dealership, roles, user, viewpoint, viewpoints, selectViewpoint } = useViewpoint(dealershipId);
  const { prefs } = usePrefs();
  const tower = prefs.dashboardTheme === "tower";
  // The layout sends a management viewpoint to the store dashboard; rendering a second redirect here made the two fight and freeze the page.
  if (isManagementView(viewpoint)) return null;
  return (
    <DashboardAssistant dealershipId={dealershipId} roles={roles}>
      {tower ? (
        <div className="pb-24">
          <SalesTower dealershipId={dealershipId} dealershipName={dealership?.name ?? "Dealership"} roles={roles} me={user.id} scope="c" viewAs="salesperson" onViewAs={(v) => { selectViewpoint(v); }} />
        </div>
      ) : (
        <div className="dashboard-home editorial-home mx-auto max-w-[1400px] space-y-6">
          <header className="pt-3">
            {viewpoints.length > 1 && <div className="flex flex-wrap justify-end gap-2">
              <div role="radiogroup" aria-label="View as" className="dash-style-toggle">
                {viewpoints.map((v) => <button key={v} type="button" role="radio" aria-checked={v === viewpoint} onClick={() => { if (v !== viewpoint) selectViewpoint(v); }}>{VIEWPOINT_LABEL[v]}</button>)}
              </div>
            </div>}
            <p className="text-xs text-muted-foreground">DealerIQ 2.0 · {dealership?.name}</p>
            <h1 className="mt-2 text-3xl font-semibold">My dashboard</h1>
            <p className="mt-2 text-sm text-muted-foreground">Your day: your game plan, your manager's game plan and today's appointments.</p>
          </header>
          <MyGamePlan dealershipId={dealershipId} me={user.id} />
          <GamePlan dealershipId={dealershipId} me={user.id} />
          {/* The match-up card keeps its own scoreboard styling, which lives under the sales-tower scope. */}
          <div className="sales-tower"><MatchupCard dealershipId={dealershipId} who={user.id} scope="c" /></div>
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
