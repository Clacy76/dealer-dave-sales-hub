import { pageMeta } from "@/lib/route-meta";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/WorkspaceShell";
import { auditQuery, locationsQuery, teamQuery } from "@/lib/queries";
import { useWorkspace } from "@/lib/use-workspace";
import { isManager } from "@/lib/modules";
import { FollowUpCommandCenter } from "@/components/followup/FollowUpCommandCenter";

export const Route = createFileRoute("/_authenticated/d/$dealershipId/")({
  head: () => pageMeta("Inventory dashboard — DealerIQ Sales Hub", "Dealership inventory and print portal overview."),
  component: Dashboard,
});

function Dashboard() {
  const { dealershipId } = Route.useParams();
  const { dealership, roles } = useWorkspace(dealershipId);
  const team = useQuery(teamQuery(dealershipId));
  const locations = useQuery(locationsQuery(dealershipId));
  const audit = useQuery({ ...auditQuery(dealershipId), enabled: isManager(roles) });

  const stats = [
    { label: "Active team members", value: team.data?.filter((m) => m.active).length },
    { label: "Locations", value: locations.data?.length },
    { label: "Vehicles", value: 0, note: "Inventory arrives in Phase 2" },
    { label: "Open leads", value: 0, note: "Leads arrive in Phase 6" },
  ];

  return (
    <>
      <PageHeader title="Dashboard" description={dealership?.name} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-lg border bg-card p-5 shadow-card">
            <p className="text-sm text-muted-foreground">{s.label}</p>
            <p className="mt-2 font-display text-3xl font-bold">{s.value ?? "—"}</p>
            {s.note && <p className="mt-1 text-xs text-muted-foreground">{s.note}</p>}
          </div>
        ))}
      </div>

      {isManager(roles) && <div className="mt-6"><FollowUpCommandCenter dealershipId={dealershipId} compact /></div>}

      <h2 className="mt-10 text-lg font-bold">Get set up</h2>
      <ol className="mt-3 grid gap-3 md:grid-cols-3">
        <SetupStep n={1} title="Complete dealership settings" done={!!dealership?.onboarding_completed} to={`/d/${dealershipId}/settings`} />
        <SetupStep n={2} title="Invite your sales team" done={(team.data?.length ?? 0) > 1} to={`/d/${dealershipId}/team`} />
        <SetupStep n={3} title="Import inventory" done={false} to={`/d/${dealershipId}/inventory`} />
      </ol>

      {isManager(roles) && (
        <>
          <h2 className="mt-10 text-lg font-bold">Recent activity</h2>
          <ul className="mt-3 divide-y rounded-lg border bg-card">
            {(audit.data ?? []).length === 0 && <li className="p-4 text-sm text-muted-foreground">No activity yet.</li>}
            {audit.data?.map((a) => (
              <li key={a.id} className="flex justify-between p-4 text-sm">
                <span className="font-medium">{a.action}</span>
                <time className="text-muted-foreground">{new Date(a.created_at).toLocaleString()}</time>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function SetupStep({ n, title, done, to }: { n: number; title: string; done: boolean; to: string }) {
  return (
    <li>
      <Link to={to} className="flex items-center gap-3 rounded-lg border bg-card p-4 hover:border-primary">
        <span className={done ? "flex size-8 items-center justify-center rounded-full bg-success text-sm font-bold text-success-foreground" : "flex size-8 items-center justify-center rounded-full bg-accent text-sm font-bold text-accent-foreground"}>
          {done ? "✓" : n}
        </span>
        <span className="font-medium">{title}</span>
      </Link>
    </li>
  );
}
