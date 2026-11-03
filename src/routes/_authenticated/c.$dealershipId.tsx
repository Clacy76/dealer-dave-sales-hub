import { createFileRoute, Outlet } from "@tanstack/react-router";
import { WorkspaceShell, Denied } from "@/components/WorkspaceShell";
import { useWorkspace } from "@/lib/use-workspace";
import { CONSULTANT_MODULES } from "@/lib/modules";

export const Route = createFileRoute("/_authenticated/c/$dealershipId")({
  head: () => ({
    meta: [
      { title: "My Day — DealerIQ Platform" },
      { name: "description", content: "Your leads, conversations, appointments, deals, and digital card." },
      { property: "og:title", content: "My Day — DealerIQ Platform" },
      { property: "og:description", content: "DealerIQ consultant workspace." },
    ],
  }),
  component: ConsultantLayout,
});

function ConsultantLayout() {
  const { dealershipId } = Route.useParams();
  const { roles, dealership, loading } = useWorkspace(dealershipId);
  if (loading) return <div className="p-10 text-muted-foreground" role="status">Loading…</div>;
  if (!dealership || roles.length === 0) return <Denied message="You're not a member of this dealership." />;
  const base = `/c/${dealershipId}`;
  const nav = [
    { to: base, label: "My Day" },
    ...CONSULTANT_MODULES.map((m) => (m.slug === "inventory" ? { to: `${base}/inventory`, label: m.label } : { to: `${base}/m/${m.slug}`, label: m.label, badge: `P${m.phase}` })),
  ];
  return (
    <WorkspaceShell title={dealership.name} subtitle="Consultant workspace" nav={nav}>
      <Outlet />
    </WorkspaceShell>
  );
}
