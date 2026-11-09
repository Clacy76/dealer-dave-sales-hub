import { pageMeta } from "@/lib/route-meta";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/WorkspaceShell";
import { locationsQuery, teamQuery } from "@/lib/queries";
import { RecentActivity } from "@/components/activity/RecentActivity";
import { useWorkspace } from "@/lib/use-workspace";
import { isManager } from "@/lib/modules";
import { supabase } from "@/integrations/supabase/client";
import { CollapsiblePanel, PanelPrefsProvider } from "@/components/dashboard/CollapsiblePanel";
import { FollowUpCommandCenter } from "@/components/followup/FollowUpCommandCenter";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/")({
  head: () => pageMeta("Inventory dashboard — DealerIQ Sales Hub", "Dealership inventory and print portal overview."),
  component: Dashboard,
});

function Dashboard() {
  const { dealershipId } = Route.useParams();
  const { dealership, roles, user } = useWorkspace(dealershipId);
  const team = useQuery(teamQuery(dealershipId));
  const locations = useQuery(locationsQuery(dealershipId));

  const counts = useQuery({ queryKey: ["overview-counts", dealershipId], queryFn: async () => {
    const [vehicles, leads] = await Promise.all([supabase.from("vehicles").select("id", { count: "exact", head: true }).eq("dealership_id", dealershipId), supabase.from("customers").select("id", { count: "exact", head: true }).eq("dealership_id", dealershipId).not("status", "in", "(sold,lost)")]);
    if (vehicles.error) throw vehicles.error; if (leads.error) throw leads.error; return { vehicles: vehicles.count, leads: leads.count };
  }});
  const stats = [
    { label: "Active team members", value: team.data?.filter((m) => m.active).length },
    { label: "Locations", value: locations.data?.length },
    { label: "Vehicles", value: counts.data?.vehicles },
    { label: "Open leads", value: counts.data?.leads },
  ];

  return (
    <div className="editorial-home mx-auto max-w-[1400px]">
      <PageHeader title="Dashboard" description={dealership?.name} />
      <div className="grid grid-cols-2 gap-6 border-y py-5 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="flex items-center gap-4">
            <p className="text-sm text-muted-foreground">{s.label}</p>
            <p className="font-display text-2xl font-semibold">{s.value ?? "—"}</p>
            {s.note && <p className="mt-1 text-xs text-muted-foreground">{s.note}</p>}
          </div>
        ))}
      </div>

      <PanelPrefsProvider userId={user.id}>{isManager(roles) && <div className="mt-6"><CollapsiblePanel id="overview-followups" title="Follow-up overview" icon={null} defaultOpen={false} summary="Queue and cadence status"><FollowUpCommandCenter dealershipId={dealershipId} compact /></CollapsiblePanel></div>}

      <h2 className="mt-8 text-lg font-semibold">Dealership essentials</h2>
      <ol className="mt-3 divide-y">
        <SetupStep n={1} title="Complete dealership settings" done={!!dealership?.onboarding_completed} to={`/d/${dealershipId}/settings`} />
        <SetupStep n={2} title="Invite your sales team" done={(team.data?.length ?? 0) > 1} to={`/d/${dealershipId}/team`} />
        <SetupStep n={3} title="Import inventory" done={(counts.data?.vehicles ?? 0) > 0} to={`/d/${dealershipId}/inventory`} />
      </ol>

      {isManager(roles) && user && <div className="mt-10"><RecentActivity dealershipId={dealershipId} userId={user.id} /></div>}
      </PanelPrefsProvider>
    </div>
  );
}

function SetupStep({ n, title, done, to }: { n: number; title: string; done: boolean; to: string }) {
  return (
    <li>
      <Link to={to} className="flex items-center gap-3 py-4 hover:text-primary">
        <span className={done ? "flex size-8 items-center justify-center rounded-full bg-success text-sm font-bold text-success-foreground" : "flex size-8 items-center justify-center rounded-full bg-accent text-sm font-bold text-accent-foreground"}>
          {done ? "✓" : n}
        </span>
        <span className="font-medium">{title}</span>
      </Link>
    </li>
  );
}
